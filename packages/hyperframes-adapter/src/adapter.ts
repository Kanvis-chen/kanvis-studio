import { randomUUID } from "node:crypto";
import { mkdir, rm, stat, unlink } from "node:fs/promises";
import { availableParallelism, totalmem } from "node:os";
import path from "node:path";

import { ffmpegExecutable, ffprobeExecutable, npxArguments, npxExecutable, runCommand, type CommandResult } from "./command.js";

export type HyperFramesQuality = "draft" | "standard" | "high";

export type HyperFramesCheck = {
  command: "lint" | "check";
  ok: boolean;
  output: unknown;
  stderr: string;
};

export type HyperFramesInspection = {
  ok: boolean;
  projectDir: string;
  checks: HyperFramesCheck[];
};

export type VerifiedVideo = {
  filePath: string;
  sizeBytes: number;
  durationSeconds: number;
  formatName: string;
  hasAudio?: boolean;
};

function parseJsonOutput(output: string): unknown {
  const firstObject = output.indexOf("{");
  const firstArray = output.indexOf("[");
  const start = firstObject < 0 ? firstArray : firstArray < 0 ? firstObject : Math.min(firstObject, firstArray);
  const end = Math.max(output.lastIndexOf("}"), output.lastIndexOf("]"));
  if (start < 0 || end < start) throw new Error("HyperFrames command did not return JSON.");
  return JSON.parse(output.slice(start, end + 1));
}

export function hyperFramesArgs(command: string, projectDir: string, extra: string[] = []): string[] {
  return ["--yes", "--prefer-offline", "hyperframes", command, projectDir, ...extra];
}

export function isRecoverableFrameRenderFailure(result: CommandResult): boolean {
  const output = `${result.stdout}\n${result.stderr}`;
  return /captured 0 of expected|coverage 0(?:\.0+)?%|"totalFramesExtracted"\s*:\s*0/i.test(output)
    || /captured-frames[\s\S]{0,500}(?:no such file|enoent)|(?:no such file|enoent)[\s\S]{0,500}captured-frames/i.test(output);
}

export function recommendedHyperFramesWorkers(
  logicalProcessors = availableParallelism(),
  memoryBytes = totalmem(),
): number {
  const memoryGiB = memoryBytes / (1024 ** 3);
  if (logicalProcessors >= 16 && memoryGiB >= 16) return 8;
  if (logicalProcessors >= 8 && memoryGiB >= 8) return 4;
  return Math.max(1, Math.min(2, Math.floor(logicalProcessors / 2)));
}

async function removeFileIfPresent(filePath: string): Promise<void> {
  await unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}

async function runHyperFramesJson(command: HyperFramesCheck["command"], projectDir: string, signal?: AbortSignal): Promise<HyperFramesCheck> {
  const result = await runCommand(npxExecutable(), npxArguments(hyperFramesArgs(command, projectDir, ["--json"])), {
    cwd: projectDir,
    ...(signal ? { signal } : {}),
  });
  let output: unknown = null;
  try {
    output = parseJsonOutput(result.stdout);
  } catch {
    output = { raw: result.stdout.trim() };
  }
  return { command, ok: result.exitCode === 0, output, stderr: result.stderr.trim() };
}

export async function inspectHyperFramesProject(projectDirInput: string, signal?: AbortSignal): Promise<HyperFramesInspection> {
  const projectDir = path.resolve(projectDirInput);
  const entry = await stat(path.join(projectDir, "index.html")).catch(() => null);
  if (!entry?.isFile()) throw new Error(`HyperFrames project is missing index.html: ${projectDir}`);
  const checks: HyperFramesCheck[] = [];
  for (const command of ["lint", "check"] as const) {
    checks.push(await runHyperFramesJson(command, projectDir, signal));
    if (!checks.at(-1)?.ok) break;
  }
  return { ok: checks.every((check) => check.ok), projectDir, checks };
}

export async function lintHyperFramesProject(projectDirInput: string, signal?: AbortSignal): Promise<HyperFramesInspection> {
  const projectDir = path.resolve(projectDirInput);
  const entry = await stat(path.join(projectDir, "index.html")).catch(() => null);
  if (!entry?.isFile()) throw new Error(`HyperFrames project is missing index.html: ${projectDir}`);
  const check = await runHyperFramesJson("lint", projectDir, signal);
  return { ok: check.ok, projectDir, checks: [check] };
}

export async function renderHyperFramesProject(input: {
  projectDir: string;
  outputFile: string;
  quality?: HyperFramesQuality;
  fps?: 24 | 30 | 60;
  variables?: Record<string, string | number | boolean>;
  gpu?: boolean;
  signal?: AbortSignal;
  onOutput?: (stream: "stdout" | "stderr", text: string) => void;
}): Promise<CommandResult> {
  const projectDir = path.resolve(input.projectDir);
  const outputFile = path.resolve(input.outputFile);
  const extractCacheDir = path.join(projectDir, ".visualhyper", "extract-cache");
  await mkdir(extractCacheDir, { recursive: true });
  const extra = [
    "--output", outputFile,
    "--quality", input.quality ?? "standard",
    "--fps", String(input.fps ?? 30),
    "--workers", String(recommendedHyperFramesWorkers()),
    "--frames-cache-dir", extractCacheDir,
    "--strict",
  ];
  if (input.gpu !== false) extra.push("--gpu");
  if (input.variables && Object.keys(input.variables).length > 0) {
    extra.push("--variables", JSON.stringify(input.variables), "--strict-variables");
  }
  const args = hyperFramesArgs("render", projectDir, extra);
  const runAttempt = async (): Promise<CommandResult> => {
    const renderTempDir = path.join(projectDir, ".visualhyper", "temp", `render-${randomUUID()}`);
    await mkdir(renderTempDir, { recursive: true });
    try {
      return await runCommand(npxExecutable(), npxArguments(args), {
        cwd: projectDir,
        ...(input.signal ? { signal: input.signal } : {}),
        ...(input.onOutput ? { onOutput: input.onOutput } : {}),
        maxOutputBytes: 8 * 1024 * 1024,
        env: { TEMP: renderTempDir, TMP: renderTempDir, TMPDIR: renderTempDir, HYPERFRAMES_EXTRACT_CACHE_DIR: extractCacheDir },
      });
    } finally {
      await rm(renderTempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  };

  let result = await runAttempt();
  if (result.exitCode !== 0 && !input.signal?.aborted && isRecoverableFrameRenderFailure(result)) {
    input.onOutput?.("stderr", "\n[Kanvis] 检测到损坏或缺失的帧缓存，正在清理后自动重试一次。\n");
    await Promise.all([
      rm(extractCacheDir, { recursive: true, force: true }),
      removeFileIfPresent(outputFile),
    ]);
    await mkdir(extractCacheDir, { recursive: true });
    result = await runAttempt();
  }
  if (result.exitCode !== 0) throw new Error(`HyperFrames render failed (${result.exitCode}): ${result.stderr.trim() || result.stdout.trim()}`);
  return result;
}

export async function muxAudioTrack(input: {
  videoFile: string;
  audioFile: string;
  outputFile: string;
  startMs?: number;
  durationMs?: number;
  volume?: number;
  signal?: AbortSignal;
}): Promise<CommandResult> {
  const videoFile = path.resolve(input.videoFile);
  const audioFile = path.resolve(input.audioFile);
  const outputFile = path.resolve(input.outputFile);
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", videoFile];
  if ((input.startMs ?? 0) > 0) args.push("-itsoffset", String(input.startMs! / 1_000));
  args.push("-i", audioFile, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k");
  if (input.volume !== undefined && input.volume !== 1) args.push("-filter:a", `volume=${Math.max(0, input.volume)}`);
  if (input.durationMs && input.durationMs > 0) args.push("-t", String(input.durationMs / 1_000));
  args.push("-shortest", "-movflags", "+faststart", outputFile);
  const result = await runCommand(ffmpegExecutable(), args, {
    cwd: path.dirname(outputFile),
    ...(input.signal ? { signal: input.signal } : {}),
    maxOutputBytes: 2 * 1024 * 1024,
  });
  if (result.exitCode !== 0) throw new Error(`FFmpeg audio mux failed (${result.exitCode}): ${result.stderr.trim() || result.stdout.trim()}`);
  return result;
}

export async function verifyRenderedVideo(filePathInput: string, signal?: AbortSignal): Promise<VerifiedVideo> {
  const filePath = path.resolve(filePathInput);
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile() || info.size < 1_024) throw new Error(`Rendered video is missing or implausibly small: ${filePath}`);
  const result = await runCommand(ffprobeExecutable(), [
    "-v", "error",
    "-show_entries", "format=duration,format_name:stream=codec_type",
    "-of", "json",
    filePath,
  ], { cwd: path.dirname(filePath), ...(signal ? { signal } : {}) });
  if (result.exitCode !== 0) throw new Error(`ffprobe could not decode rendered video: ${result.stderr.trim()}`);
  const parsed = parseJsonOutput(result.stdout) as { format?: { duration?: string; format_name?: string }; streams?: Array<{ codec_type?: string }> };
  const durationSeconds = Number(parsed.format?.duration);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error("Rendered video has no positive duration.");
  return { filePath, sizeBytes: info.size, durationSeconds, formatName: parsed.format?.format_name ?? "unknown", hasAudio: parsed.streams?.some((stream) => stream.codec_type === "audio") ?? false };
}
