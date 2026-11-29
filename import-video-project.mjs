/**
 * 把一个「视频工程项目」导入 KANVIS 动效工作台。
 *
 * 用法（工作台 dev 服务已在 127.0.0.1:41735 运行时）：
 *   node import-video-project.mjs <工程目录> [--dry]
 *
 * 它会做三件事：
 *   1. 在工程目录里找编排文件（work/motion-studio/project.json → *.motion-studio.json → kanvis.project.json）
 *   2. 找主视频（编排里的 videoUrl 同名文件 → input/视频.mp4 → input/*.mp4 里最大的一个）
 *      并【硬链接】到 local-media/，不复制、不额外占磁盘
 *   3. 把编排快照 POST 到 /api/save-project，工作台刷新即可看到
 *
 * 依赖：本机 node（v18+，有全局 fetch）。
 */

import fs from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const API = process.env.KANVIS_STUDIO_URL ?? "http://127.0.0.1:41735";
const ROOT = resolve(process.argv[2] ?? "");
const DRY = process.argv.includes("--dry");

const log = (...args) => console.log(...args);

if (!ROOT || !existsSync(ROOT)) {
  console.error("用法: node import-video-project.mjs <工程目录> [--dry]");
  process.exit(1);
}

const WORKSPACE = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const MEDIA_DIR = join(WORKSPACE, "local-media");

/* ---------- 1. 找编排文件 ---------- */
const candidateSnapshots = [
  "work/motion-studio/project.json",
  "work/motion-layer.json",
  "work/instances.json",
  "kanvis.project.json",
];

let snapshotPath = null;
for (const rel of candidateSnapshots) {
  const p = join(ROOT, rel);
  if (existsSync(p)) {
    snapshotPath = p;
    break;
  }
}
if (!snapshotPath) {
  // 兜底：递归找一层里的 project.json
  const entries = await fs.readdir(join(ROOT, "work"), { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (e.isFile() && e.name.endsWith(".json")) {
      const p = join(ROOT, "work", e.name);
      const text = await fs.readFile(p, "utf8").catch(() => "");
      if (text.includes("\"instances\"")) {
        snapshotPath = p;
        break;
      }
    }
  }
}
if (!snapshotPath) {
  console.error("没找到编排文件（需要含 instances 的 json）");
  process.exit(1);
}
log("编排文件:", snapshotPath.replace(ROOT, ""));

const raw = JSON.parse(await fs.readFile(snapshotPath, "utf8"));
const instances = Array.isArray(raw.instances) ? raw.instances : [];
if (instances.length === 0) {
  console.error("编排里没有动效实例，放弃导入");
  process.exit(1);
}

/* ---------- 2. 找主视频并接入 local-media ---------- */
const wantedMedia = typeof raw.videoUrl === "string" ? basename(raw.videoUrl) : "";
const mediaFiles = [];
const walk = async (dir, depth = 0) => {
  if (depth > 3) return;
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      await walk(p, depth + 1);
    } else if (/\.(mp4|mov|webm|m4v)$/i.test(e.name)) {
      mediaFiles.push(p);
    }
  }
};
await walk(ROOT);

let sourceVideo =
  mediaFiles.find((p) => basename(p) === wantedMedia) ??
  mediaFiles.find((p) => p.includes(`${"input"}\\视频.mp4`)) ??
  mediaFiles.sort((a, b) => statSync(b).size - statSync(a).size)[0] ??
  null;

let videoUrl = raw.videoUrl;
let videoName = raw.videoName;
let videoDuration = raw.videoDuration;

if (sourceVideo) {
  const targetName = wantedMedia || basename(sourceVideo);
  const target = join(MEDIA_DIR, targetName);
  if (!existsSync(target)) {
    if (DRY) {
      log(`[dry] 将硬链接视频 → local-media/${targetName}`);
    } else {
      await fs.mkdir(MEDIA_DIR, { recursive: true });
      await fs.link(sourceVideo, target);
      log("视频已硬链接（不占额外空间）:", targetName);
    }
  } else {
    log("视频已存在，跳过:", targetName);
  }
  videoUrl = `/api/media/${targetName}`;
  videoName = videoName || basename(sourceVideo);
} else {
  log("⚠ 工程目录里没找到视频文件，只导入编排");
}

/* ---------- 3. 提交到工作台 ---------- */
const snapshot = {
  version: 1,
  name: raw.name || basename(ROOT),
  activeComponentId: raw.activeComponentId || "",
  componentName: raw.componentName || "内置组件目录",
  sourceIncludesVideo: Boolean(raw.sourceIncludesVideo),
  videoName,
  videoUrl,
  videoDuration,
  instances,
  currentFrame: 0,
  theme: raw.theme || "dark",
  timelineHeight: raw.timelineHeight || 230,
  updatedAt: raw.updatedAt,
};

log(`实例数: ${instances.length}｜时长: ${videoDuration ?? "?"}s｜视频: ${videoName ?? "无"}`);

if (DRY) {
  log("[dry] 未提交，快照预览完成");
  process.exit(0);
}

const res = await fetch(`${API}/api/save-project`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: snapshot.name, snapshot }),
});
const json = await res.json();
if (!res.ok || !json.ok) {
  console.error("提交失败:", JSON.stringify(json));
  process.exit(1);
}
log("✅ 已导入:", json.project?.name, "| 实例", json.project?.instanceCount);
log("打开工作台:", API);
