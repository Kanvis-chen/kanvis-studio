// Kanvis Video Copyright (c) 2026 Kanvis Chen MIT License - https://opensource.org/licenses/MIT

import {
  Captions,
  Check,
  ChevronLeft,
  CircleAlert,
  FileVideo,
  Folder,
  History,
  Layers,
  Library,
  LoaderCircle,
  type LucideIcon,
  Redo2,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { EditableLayerPatch, EditableParameter, EditableParameterValue, VisualArtifact } from "@visualhyper/core";
import { MOTION_CATALOG, MOTION_SCENE_PACK_VERSION, renderMotionComponentSvg } from "@visualhyper/core";
import type { ProjectOperation } from "@visualhyper/core";

import {
  addArtifactLayer,
  deleteArtifactLayer,
  getArtifact,
  isMcpSession,
  inspectRemotionProject,
  importRemotionAsMedia,
  importRemotionNative,
  exportRemotionRoundtrip,
  generateAduProject,
  importAduProject,
  probeAduSkill,
  planSemanticCaptions,
  renderRemotionNativePreview,
  registerMotionPackageVersion,
  redoArtifactEdit,
  setArtifactQualityIssueIgnored,
  splitArtifactLayer,
  startPreview,
  undoArtifactEdit,
  uploadAsset,
  updateArtifactParameter,
  updateArtifactLayer,
  type ResolvedArtifactClient,
  type RemotionInspectionClient,
} from "../api";
import { parseSrt } from "../srt-import";
import { lintComposition, qualityIssueKey } from "../composition-lint";
import { resolveTrackControls, useEditorStore } from "../store";
import { motionPackageToLayers, parseMotionPackage } from "../motion-import";
import { ArtifactCanvas, type LayerPreviewDraft } from "./ArtifactCanvas";
import { ArtifactInspector } from "./ArtifactInspector";
import { ArtifactTimeline, canSplitLayerAtFrame } from "./ArtifactTimeline";
import { editorShortcutAction, SHORTCUT_HELP_GROUPS, SHORTCUT_LABELS } from "./keyboard-shortcuts";
import { parseAIIntent } from "./ai-commands";
import { ChatPanel } from "./ChatPanel";
import { OperationToast } from "./OperationToast";

const MIN_DURATION_FRAMES = 3;

function formatTimeFromFrame(frame: number, fps: number): string {
  const seconds = frame / fps;
  const minutes = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(1);
  return `${minutes}:${secs.padStart(4, "0")}`;
}

const modeLabels = { animation: "纯动画视频", avatar: "动画 + 数字人", footage: "动画 + 真人素材" } as const;
const statusLabels = { "building": "正在制作", "preview-ready": "可以预览", "rendering": "正在渲染", "rendered": "已完成", "failed": "制作失败" } as const;

export function artifactStatusText(artifact: Pick<VisualArtifact, "outputs" | "status">): string {
  if (artifact.status === "preview-ready" && artifact.outputs.some((output) => output.kind === "video")) return "有修改待导出";
  return statusLabels[artifact.status];
}

// ── Resource Panel Tabs ──────────────────────────────────────────────

type ResourceTabDef = { id: "media" | "effects" | "templates" | "layers" | "ai"; label: string; icon: LucideIcon };
const RESOURCE_TABS: ResourceTabDef[] = [
  { id: "media", label: "素材", icon: Library },
  { id: "effects", label: "特效", icon: Sparkles },
  { id: "templates", label: "模板", icon: Wand2 },
  { id: "layers", label: "图层", icon: Layers },
  { id: "ai", label: "AI", icon: Send },
];

/**
 * A task-oriented entrypoint for the native catalog.  The grouping follows
 * the editing jobs people expect from an overlay editor (persistent context,
 * proof, data, comparison, annotation, etc.), rather than exposing only the
 * renderer's technical categories.  Each entry remains a Kanvis component,
 * with its own editable props and timeline instance.
 */
const OVERLAY_EDITING_COLLECTIONS = [
  { label: "常驻信息", description: "全片章节与字幕锚点", componentIds: ["ChapterMarker", "CaptionHighlight"] },
  { label: "证据实证", description: "素材、出处与可信背书", componentIds: ["EvidenceCard", "SourceCitation"] },
  { label: "数据指标", description: "进度、计数、排行与趋势", componentIds: ["ProgressRing", "FlipCounter", "Leaderboard", "LineTrend"] },
  { label: "对比取舍", description: "方案、前后与观点对照", componentIds: ["CompareSplit", "BeforeAfter"] },
  { label: "金句观点", description: "观点强调和高能关键词", componentIds: ["QuoteLockup", "KeywordBurst"] },
  { label: "步骤流程", description: "步骤、清单和执行路径", componentIds: ["StepFlow", "Checklist"] },
  { label: "教程标注", description: "概念解释与画面指示", componentIds: ["DefinitionCard", "FocusReticle"] },
  { label: "文字进场", description: "标题与遮罩揭示", componentIds: ["TitleReveal", "MaskReveal"] },
  { label: "人物锚定", description: "人物、术语和身份信息", componentIds: ["LowerThird"] },
  { label: "画面扩展", description: "画中画、设备框与画廊", componentIds: ["VideoInset", "DeviceMockup", "GalleryStrip"] },
] as const;

export function EditorShell() {
  const setMode = useEditorStore((state) => state.setMode);
  const project = useEditorStore((state) => state.project);
  const commitProject = useEditorStore((state) => state.commit);
  const resourceTab = useEditorStore((state) => state.resourceTab);
  const setResourceTab = useEditorStore((state) => state.setResourceTab);
  const inspectorMode = useEditorStore((state) => state.inspectorMode);
  const setInspectorMode = useEditorStore((state) => state.setInspectorMode);
  const leftPanelVisible = useEditorStore((state) => state.leftPanelVisible);
  const rightPanelVisible = useEditorStore((state) => state.rightPanelVisible);
  const toggleLeftPanel = useEditorStore((state) => state.toggleLeftPanel);
  const toggleRightPanel = useEditorStore((state) => state.toggleRightPanel);
  const toggleAIPanel = useEditorStore((state) => state.toggleAIPanel);

  const [resolved, setResolved] = useState<ResolvedArtifactClient | null>(null);
  const resolvedRef = useRef<ResolvedArtifactClient | null>(null);
  const commitQueue = useRef<Promise<void>>(Promise.resolve());
  // B12 修复:追踪尚未落盘的"待合并 commit"，避免用户在 commit 飞行途中点撤销被禁用，
  // 也避免 commit 真正落盘前 canUndo 短暂为 false 引发按钮闪烁
  const [pendingCommits, setPendingCommits] = useState(0);
  const previewAttempted = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewing, setPreviewing] = useState(false);
  // M1 多选迁移（spec 4.3.2 / 4.5）：用 selectedLayerIds 数组作为唯一真实源，
  // 派生 selectedLayerId（数组最后一个 = 最近选中 = 剪映语义的主选）供所有
  // 现有单选消费者（Canvas / LayersPanel / Inspector / AI 指令处理器）复用，避免大面积改签名。
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  // noUncheckedIndexedAccess 下 selectedLayerIds[i] 为 string | undefined，用 ?? "" 收敛为 string，
  // 保持原 selectedLayerId: string 契约（LayersPanel / ArtifactCanvas 的 selectedLayerId 必填 string）。
  const selectedLayerId = selectedLayerIds[selectedLayerIds.length - 1] ?? "";
  const [currentFrame, setCurrentFrame] = useState(0);
  const currentFrameRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [previewDraft, setPreviewDraft] = useState<LayerPreviewDraft | null>(null);
  const [muted, setMuted] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const aiMessages = useEditorStore((state) => state.aiMessages);
  const addAIMessage = useEditorStore((state) => state.addAIMessage);
  const clearAIMessages = useEditorStore((state) => state.clearAIMessages);
  const aiPanelOpen = useEditorStore((state) => state.aiPanelOpen);
  const pushToast = useEditorStore((state) => state.pushToast);
  const previewDraftSequence = useRef(0);
  currentFrameRef.current = currentFrame;
  // M4 任务 4：hover 预览帧桥接。时间线标尺 hover 时派发 onHoverPreview(frame)，
  // ArtifactCanvas 临时 SEEK 到该帧；离开标尺派发 onHoverPreview(null) 恢复。
  // rAF 节流：pointermove 高频触发，合并到每帧一次 setState，避免 iframe postMessage 风暴。
  // hover 期间强制暂停（剪映语义：hover 预览不与播放叠加），离开后不自动恢复播放。
  const [hoverPreviewFrame, setHoverPreviewFrame] = useState<number | null>(null);
  const hoverPreviewRafRef = useRef<number | null>(null);
  const pendingHoverFrameRef = useRef<number | null | undefined>(undefined);
  const onHoverPreview = (frame: number | null) => {
    pendingHoverFrameRef.current = frame;
    if (hoverPreviewRafRef.current !== null) return;
    hoverPreviewRafRef.current = requestAnimationFrame(() => {
      hoverPreviewRafRef.current = null;
      const next = pendingHoverFrameRef.current;
      if (next === undefined) return;
      pendingHoverFrameRef.current = undefined;
      setHoverPreviewFrame(next);
      if (next !== null) setPlaying(false);
    });
  };
  useEffect(() => {
    return () => { if (hoverPreviewRafRef.current !== null) cancelAnimationFrame(hoverPreviewRafRef.current); };
  }, []);

  async function refresh() {
    try {
      const next = await getArtifact();
      resolvedRef.current = next;
      setResolved(next);
      setSelectedLayerIds((current) => {
        const prev = current[0] ?? "";
        const keep = next?.artifact.editableLayers.some((layer) => layer.id === prev && !layer.deleted);
        const id = keep ? prev : next?.artifact.editableLayers.find((layer) => !layer.deleted)?.id ?? "";
        return current.length === 1 && current[0] === id ? current : [id];
      });
      setError("");
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "视频项目加载失败"); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void refresh();
    let eventSource: EventSource | null = null;
    let fallbackTimer: number | null = null;
    let reconnectTimer: number | null = null;
    // B14 修复:SSE 错误重连改为指数退避（2s/4s/8s/16s/30s/30s…），避免服务不可用时持续打满日志与带宽
    let consecutiveFailures = 0;
    const backoffMs = () => {
      const base = Math.min(30_000, 2_000 * 2 ** consecutiveFailures);
      // 抖动 ±20%，避免多客户端在同一时刻重连风暴
      return Math.round(base * (0.8 + Math.random() * 0.4));
    };
    const scheduleReconnect = () => {
      if (reconnectTimer !== null) return;
      const delay = backoffMs();
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (!eventSource) startSse();
      }, delay);
    };
    const startSse = () => {
      try {
        eventSource = new EventSource("/api/events");
        const onOpen = () => {
          // 重连成功，重置失败计数
          consecutiveFailures = 0;
        };
        eventSource.addEventListener("open", onOpen);
        eventSource.addEventListener("artifact", () => {
          const active = document.activeElement;
          if (active instanceof HTMLElement && active.closest(".artifact-parameter-panel,.artifact-layer-inline-editor,.timeline-caption-editor,.ai-chat-input")) return;
          void refresh();
        });
        eventSource.addEventListener("artifact-error", () => { void refresh(); });
        eventSource.onerror = () => {
          eventSource?.close();
          eventSource = null;
          consecutiveFailures += 1;
          if (fallbackTimer === null) {
            // 兜底轮询：只有当 SSE 长时间（>5 次重连）失败才启动，避免和服务端争抢
            fallbackTimer = window.setInterval(() => {
              const active = document.activeElement;
              if (active instanceof HTMLElement && active.closest(".artifact-parameter-panel,.artifact-layer-inline-editor,.timeline-caption-editor,.ai-chat-input")) return;
              void refresh();
            }, 30_000);
          }
          scheduleReconnect();
        };
      } catch {
        consecutiveFailures += 1;
        fallbackTimer = window.setInterval(() => {
          const active = document.activeElement;
          if (active instanceof HTMLElement && active.closest(".artifact-parameter-panel,.artifact-layer-inline-editor,.timeline-caption-editor,.ai-chat-input")) return;
          void refresh();
        }, 5_000);
        scheduleReconnect();
      }
    };
    startSse();
    return () => {
      eventSource?.close();
      if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    };
  }, []);

  // ── Unified History (merged project + artifact undo/redo) ──────────
  async function history(direction: "undo" | "redo") {
    // Try artifact-level history first (layer edits, parameter changes)
    try {
      const next = direction === "undo" ? await undoArtifactEdit() : await redoArtifactEdit();
      resolvedRef.current = next;
      setResolved(next);
      setSelectedLayerIds((current) => {
        const prev = current[0] ?? "";
        const keep = next.artifact.editableLayers.some((layer) => layer.id === prev && !layer.deleted);
        const id = keep
          ? prev
          : next.artifact.editableLayers.find((layer) => !layer.deleted && currentFrameRef.current >= layer.startFrame && currentFrameRef.current < layer.startFrame + layer.durationFrames)?.id
            ?? next.artifact.editableLayers.find((layer) => !layer.deleted)?.id
            ?? "";
        return [id];
      });
      setError("");
      if (next.engineHtmlPatched) reloadPreviewIframe();
      window.dispatchEvent(new Event("kanvis:artifact-changed"));
      return;
    }
    catch (cause) {
      // If artifact history fails, fall back to project-level history
      if (direction === "undo") await useEditorStore.getState().undo();
      else await useEditorStore.getState().redo();
      if (cause instanceof Error && !cause.message.includes("no")) setError(cause.message);
    }
  }

  useEffect(() => {
    const onHistory = (event: Event) => {
      const direction = (event as CustomEvent<"undo" | "redo">).detail;
      if (direction === "undo" || direction === "redo") void history(direction);
    };
    window.addEventListener("kanvis:artifact-history", onHistory);
    return () => window.removeEventListener("kanvis:artifact-history", onHistory);
  }, []);

  // ── Keyboard Shortcuts (JianYing style) ────────────────────────────
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (document.activeElement?.matches("input,textarea,select,[contenteditable='true']")) return;
      const action = editorShortcutAction(event);
      if (!action) return;

      switch (action) {
        case "undo":
          event.preventDefault();
          void history("undo");
          break;
        case "redo":
          event.preventDefault();
          void history("redo");
          break;
        case "toggle-playback":
          event.preventDefault();
          setPlaying((value) => !value);
          break;
        case "seek-prev-frame":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame((f) => Math.max(0, f - 1));
          break;
        case "seek-next-frame":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame((f) => {
            const max = resolvedRef.current?.artifact.canvas?.durationFrames ?? 1;
            return Math.min(max - 1, f + 1);
          });
          break;
        case "seek-prev-second":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame((f) => {
            const fps = resolvedRef.current?.artifact.canvas?.fps ?? 30;
            return Math.max(0, f - Math.round(fps));
          });
          break;
        case "seek-next-second":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame((f) => {
            const fps = resolvedRef.current?.artifact.canvas?.fps ?? 30;
            const max = resolvedRef.current?.artifact.canvas?.durationFrames ?? 1;
            return Math.min(max - 1, f + Math.round(fps));
          });
          break;
        case "seek-to-start":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame(0);
          break;
        case "seek-to-end":
          event.preventDefault();
          setPlaying(false);
          setCurrentFrame((f) => {
            const max = resolvedRef.current?.artifact.canvas?.durationFrames ?? 1;
            return Math.max(0, max - 1);
          });
          break;
        case "toggle-left-panel":
          event.preventDefault();
          toggleLeftPanel();
          break;
        case "toggle-right-panel":
          event.preventDefault();
          toggleRightPanel();
          break;
        case "toggle-mute":
          event.preventDefault();
          setMuted((m) => !m);
          break;
        case "toggle-fullscreen":
          event.preventDefault();
          void document.querySelector(".artifact-canvas-shell")?.requestFullscreen();
          break;
        case "cycle-playback-speed": {
          event.preventDefault();
          // M3 spec 4.3：L 循环 1x→2x→4x→8x→1x。重新按 L 不暂停，只调速；从 1x 起按 L 自动开始播放。
          const cur = useEditorStore.getState().playbackSpeed;
          const next = cur === 1 ? 2 : cur === 2 ? 4 : cur === 4 ? 8 : 1;
          useEditorStore.getState().setPlaybackSpeed(next);
          if (next > 1) setPlaying(true);
          pushToast(`倍速 ${next}x`, "info");
          break;
        }
        case "pause-playback":
          event.preventDefault();
          setPlaying(false);
          // K 暂停后倍速回到 1x（与剪映一致：K 是暂停语义，不是临时减速）
          useEditorStore.getState().setPlaybackSpeed(1);
          break;
        case "toggle-hand-tool":
          event.preventDefault();
          useEditorStore.getState().setHandToolActive(!useEditorStore.getState().isHandToolActive);
          break;
        case "toggle-snap":
          event.preventDefault();
          useEditorStore.getState().toggleSnap();
          pushToast(useEditorStore.getState().snapEnabled ? "吸附已开启" : "吸附已关闭", "info");
          break;
        case "deselect-all":
          event.preventDefault();
          setSelectedLayerIds([]);
          useEditorStore.getState().clearSelection();
          break;
        // NOTE (G0 / spec 4.3.0): split-at-playhead 与 delete-selected 已从本处移除。
        // 时间线片段/字幕的分割与删除由 ArtifactTimeline 自身的 keydown 统一处理
        // （经 timelineShortcutAction + onSplit/onDelete），此处若再处理会造成
        // Ctrl+B / Delete 双触发。zoom / ripple / select-all 等仍经 kanvis:shortcut 派发。
        case "zoom-in":
        case "zoom-out":
        case "zoom-fit":
        case "duplicate-clip":
        case "select-all":
        case "ripple-delete":
          // These are handled by the timeline component via custom events
          window.dispatchEvent(new CustomEvent("kanvis:shortcut", { detail: action }));
          event.preventDefault();
          break;
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [selectedLayerId, toggleLeftPanel, toggleRightPanel]);

  const videoOutputIndex = useMemo(() => resolved?.artifact.outputs.findIndex((output) => output.kind === "video") ?? -1, [resolved]);

  function commit(parameter: EditableParameter, value: EditableParameterValue) {
    setPendingCommits((count) => count + 1);
    commitQueue.current = commitQueue.current.then(async () => {
      const current = resolvedRef.current;
      const latestParameter = current?.artifact.capabilities.editableParameters.find((item) => item.id === parameter.id);
      if (!current || !latestParameter || Object.is(latestParameter.value, value)) {
        setPendingCommits((count) => Math.max(0, count - 1));
        return;
      }
      try {
        const next = await updateArtifactParameter(current.artifact.editRevision, parameter.id, value);
        resolvedRef.current = next;
        setResolved(next);
        setError("");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "参数保存失败");
        await refresh();
      } finally {
        setPendingCommits((count) => Math.max(0, count - 1));
      }
    });
  }

  function commitLayer(layerId: string, patch: EditableLayerPatch): Promise<boolean> {
    let saved = false;
    setPendingCommits((count) => count + 1);
    const queued = commitQueue.current.then(async () => {
      const current = resolvedRef.current;
      if (!current) { setPendingCommits((count) => Math.max(0, count - 1)); return; }
      const prevLayer = current.artifact.editableLayers.find((l) => l.id === layerId);
      try {
        const next = await updateArtifactLayer(current.artifact.editRevision, layerId, patch);
        resolvedRef.current = next;
        setResolved(next);
        setError("");
        saved = true;
        if (next.engineHtmlPatched) {
          if (prevLayer && typeof patch.startFrame === "number" && patch.startFrame !== prevLayer.startFrame) {
            const fps = next.artifact.canvas?.fps ?? 30;
            const updated = next.artifact.editableLayers.find((l) => l.id === layerId) ?? prevLayer;
            const entranceOffset = Math.min(Math.max(0, updated.durationFrames - 1), Math.max(1, Math.round(fps * 0.5)));
            setPlaying(false);
            setCurrentFrame(updated.startFrame + entranceOffset);
          }
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "图层保存失败");
        await refresh();
      } finally {
        setPendingCommits((count) => Math.max(0, count - 1));
      }
    });
    commitQueue.current = queued;
    return queued.then(() => saved);
  }

  async function handleAddLayer(layer: Record<string, unknown>): Promise<boolean> {
    const current = resolvedRef.current;
    if (!current) return false;
    setPendingCommits((count) => count + 1);
    try {
      const next = await addArtifactLayer(current.artifact.editRevision, layer);
      resolvedRef.current = next;
      setResolved(next);
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "添加图层失败");
      await refresh();
      return false;
    } finally {
      setPendingCommits((count) => Math.max(0, count - 1));
    }
  }

  function reloadPreviewIframe() {
    const iframe = document.querySelector<HTMLIFrameElement>(".artifact-preview-well iframe");
    if (iframe) {
      const src = iframe.src;
      iframe.src = "about:blank";
      requestAnimationFrame(() => {
        iframe.src = src;
      });
    }
  }
  useEffect(() => {
    const onProjectSaved = () => reloadPreviewIframe();
    window.addEventListener("kanvis:project-saved", onProjectSaved);
    return () => window.removeEventListener("kanvis:project-saved", onProjectSaved);
  }, []);

  function commitCaption(captionId: string, text: string): Promise<boolean> {
    return commitProject([{ type: "caption.update", captionId, text }], "修改字幕");
  }

  function previewLayerDraft(layerId: string, patch: EditableLayerPatch) {
    previewDraftSequence.current += 1;
    setPreviewDraft({ sequence: previewDraftSequence.current, layerId, patch });
  }

  function splitLayer(layerId: string, splitFrame: number): Promise<boolean> {
    let saved = false;
    setPendingCommits((count) => count + 1);
    const queued = commitQueue.current.then(async () => {
      const current = resolvedRef.current;
      if (!current) { setPendingCommits((count) => Math.max(0, count - 1)); return; }
      try {
        const previousIds = new Set(current.artifact.editableLayers.map((layer) => layer.id));
        const next = await splitArtifactLayer(current.artifact.editRevision, layerId, splitFrame);
        // B11 修复:选中所含播放头的那一半。playhead 落在右半段是常见情况；
        // 若 playhead 紧贴左半段的尾边界，也归到左半段，避免"我刚切的片突然就跑了"的错觉。
        const candidates = next.artifact.editableLayers.filter((layer) => !previousIds.has(layer.id) || layer.id === layerId);
        const containing = candidates.find((layer) => !layer.deleted && currentFrameRef.current >= layer.startFrame && currentFrameRef.current < layer.startFrame + layer.durationFrames);
        const left = candidates.find((layer) => !previousIds.has(layer.id) === false && layer.id === layerId);
        const right = candidates.find((layer) => !previousIds.has(layer.id) && layer.startFrame === splitFrame);
        const newSelectionId = containing?.id
          ?? (currentFrameRef.current < splitFrame ? left?.id : undefined)
          ?? right?.id
          ?? layerId;
        resolvedRef.current = next;
        setResolved(next);
        setSelectedLayerIds(newSelectionId ? [newSelectionId] : []);
        setError("");
        saved = true;
        if (next.engineHtmlPatched) reloadPreviewIframe();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "片段分割失败");
        await refresh();
      } finally {
        setPendingCommits((count) => Math.max(0, count - 1));
      }
    });
    commitQueue.current = queued;
    return queued.then(() => saved);
  }

  function deleteLayer(layerId: string): Promise<boolean> {
    let saved = false;
    setPendingCommits((count) => count + 1);
    const queued = commitQueue.current.then(async () => {
      const current = resolvedRef.current;
      if (!current) { setPendingCommits((count) => Math.max(0, count - 1)); return; }
      try {
        const next = await deleteArtifactLayer(current.artifact.editRevision, layerId);
        const candidates = next.artifact.editableLayers.filter((layer) => !layer.deleted);
        const nextSelection = candidates.find((layer) => currentFrameRef.current >= layer.startFrame && currentFrameRef.current < layer.startFrame + layer.durationFrames)
          ?? candidates.find((layer) => layer.startFrame >= currentFrameRef.current)
          ?? candidates.at(-1);
        resolvedRef.current = next;
        setResolved(next);
        setSelectedLayerIds(nextSelection?.id ? [nextSelection.id] : []);
        setError("");
        saved = true;
        if (next.engineHtmlPatched) reloadPreviewIframe();
        window.dispatchEvent(new Event("kanvis:artifact-changed"));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "片段删除失败");
        await refresh();
      } finally {
        setPendingCommits((count) => Math.max(0, count - 1));
      }
    });
    commitQueue.current = queued;
    return queued.then(() => saved);
  }

  async function openPreview() {
    // B6 修复:防止重复点击导致并发启动多个 preview session
    if (previewing || previewUrl) return;
    setPreviewing(true);
    try { setPreviewUrl((await startPreview()).url); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "实时预览启动失败"); }
    finally { setPreviewing(false); }
  }
  useEffect(() => {
    if (previewAttempted.current || !resolved?.artifact.editableLayers.length || !resolved.artifact.capabilities.preview || isMcpSession()) return;
    previewAttempted.current = true;
    void openPreview();
  }, [resolved]);

  // ── AI Assistant: command execution ────────────────────────────────
  // Parses natural language commands and maps them to existing editor actions.
  // In MCP session, complex commands are forwarded to Codex via sendMessageToCodex.
  async function executeAICommand(input: string): Promise<{ reply: string; status: "success" | "error" | "info" }> {
    const text = input.trim();
    if (!text) return { reply: "请输入指令。", status: "error" };
    const artifact = resolvedRef.current?.artifact;
    if (!artifact) return { reply: "视频项目尚未加载完成。", status: "error" };
    const fps = artifact.canvas?.fps ?? 30;
    const intent = parseAIIntent(text);

    const ok = (reply: string) => {
      pushToast(reply, "success");
      return { reply, status: "success" as const };
    };
    const fail = (reply: string) => {
      pushToast(reply, "error");
      return { reply, status: "error" as const };
    };
    const info = (reply: string) => {
      pushToast(reply, "info");
      return { reply, status: "info" as const };
    };

    // ── 原有指令 ────────────────────────────────────────────────────
    if (intent.kind === "split" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer) return fail("请先选中一个图层。");
      if (!canSplitLayerAtFrame(layer, currentFrameRef.current)) return fail("播放头不在选中片段内部，无法分割。");
      const success = await splitLayer(layer.id, currentFrameRef.current);
      return success ? ok(`已在 ${formatTimeFromFrame(currentFrameRef.current, fps)} 分割 ${layer.name ?? layer.id}。`) : fail("分割失败，请重试。");
    }
    if (intent.kind === "delete-selected" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer) return fail("请先选中一个图层。");
      if (layer.locked) return fail("该图层已锁定，无法删除。");
      const success = await deleteLayer(layer.id);
      return success ? ok(`已删除 ${layer.name ?? layer.id}。`) : fail("删除失败，请重试。");
    }
    if (intent.kind === "set-text" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer || !layer.allowedEdits.includes("text")) return fail("选中的图层不支持文字编辑。");
      const newText = intent.text;
      const success = await commitLayer(layer.id, { text: newText });
      return success ? ok(`已将 ${layer.name ?? layer.id} 的文案改为"${newText}"。`) : fail("文字修改失败。");
    }
    if (intent.kind === "set-duration" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer || !layer.allowedEdits.includes("durationFrames")) return fail("选中的图层不支持时长调整。");
      const newDuration = Math.max(MIN_DURATION_FRAMES, Math.round(intent.seconds * fps));
      const success = await commitLayer(layer.id, { durationFrames: newDuration });
      return success ? ok(`已将 ${layer.name ?? layer.id} 时长改为 ${intent.seconds}秒。`) : fail("时长修改失败。");
    }
    if (intent.kind === "set-position" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer || !layer.allowedEdits.includes("x")) return fail("选中的图层不支持位置调整。");
      const success = await commitLayer(layer.id, { x: intent.x, y: intent.y });
      return success ? ok(`已将 ${layer.name ?? layer.id} 位置移至 (${intent.x}, ${intent.y})。`) : fail("位置修改失败。");
    }

    // ── 播放控制 ────────────────────────────────────────────────────
    if (intent.kind === "play") {
      setPlaying(true);
      return ok("开始播放。");
    }
    if (intent.kind === "pause") {
      setPlaying(false);
      return ok("已暂停。");
    }

    // ── 跳转指令 ────────────────────────────────────────────────────
    if (intent.kind === "seek-start") {
      setPlaying(false);
      setCurrentFrame(0);
      return ok("已跳转到开头。");
    }
    if (intent.kind === "seek-end") {
      const max = artifact.canvas?.durationFrames ?? 1;
      setPlaying(false);
      setCurrentFrame(Math.max(0, max - 1));
      return ok(`已跳转到结尾。`);
    }
    if (intent.kind === "seek-to") {
      const frame = Math.round(intent.seconds * fps);
      const max = artifact.canvas?.durationFrames ?? 1;
      const target = Math.max(0, Math.min(max - 1, frame));
      setPlaying(false);
      setCurrentFrame(target);
      return ok(`已跳转到 ${intent.seconds}秒。`);
    }

    // ── 缩放控制 ────────────────────────────────────────────────────
    if (intent.kind === "zoom-in" || intent.kind === "zoom-out" || intent.kind === "zoom-fit") {
      window.dispatchEvent(new CustomEvent("kanvis:shortcut", { detail: intent.kind }));
      return ok(intent.kind === "zoom-in" ? "已放大画面。" : intent.kind === "zoom-out" ? "已缩小画面。" : "已适应窗口。");
    }

    // ── 历史控制 ────────────────────────────────────────────────────
    if (intent.kind === "undo") {
      await history("undo");
      return info("已撤销。");
    }
    if (intent.kind === "redo") {
      await history("redo");
      return info("已重做。");
    }

    // ── 变换类指令（透明度/缩放/旋转） ──────────────────────────────
    if (intent.kind === "set-opacity" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer || !layer.allowedEdits.includes("opacity")) return fail("选中的图层不支持透明度调整。");
      const opacity = intent.value / 100;
      const success = await commitLayer(layer.id, { opacity });
      return success ? ok(`已将 ${layer.name ?? layer.id} 透明度设为 ${intent.value}%。`) : fail("透明度修改失败。");
    }
    if (intent.kind === "set-scale" && selectedLayerId) {
      // TODO: scale 属性暂不支持，需要通过 width/height 实现
      return fail("缩放调整暂不支持，请手动调整图层尺寸。");
    }
    if (intent.kind === "set-rotation" && selectedLayerId) {
      const layer = artifact.editableLayers.find((l) => l.id === selectedLayerId && !l.deleted);
      if (!layer || !layer.allowedEdits.includes("rotation")) return fail("选中的图层不支持旋转调整。");
      const success = await commitLayer(layer.id, { rotation: intent.degrees });
      return success ? ok(`已将 ${layer.name ?? layer.id} 旋转 ${intent.degrees}度。`) : fail("旋转修改失败。");
    }

    // ── 样式类指令（颜色/字号） ────────────────────────────────────
    if (intent.kind === "set-color" && selectedLayerId) {
      // TODO: color 属性暂不支持，需要通过 effects 实现
      return fail("颜色调整暂不支持，请手动在属性面板调整。");
    }
    if (intent.kind === "set-font-size" && selectedLayerId) {
      // TODO: fontSize 属性暂不支持，需要通过 effects 实现
      return fail("字号调整暂不支持，请手动在属性面板调整。");
    }

    // ── 音量控制 ────────────────────────────────────────────────────
    if (intent.kind === "set-volume" && selectedLayerId) {
      // TODO: volume 属性暂不支持，需要通过 effects 实现
      return fail("音量调整暂不支持，请手动在属性面板调整。");
    }
    if (intent.kind === "mute") {
      // TODO: setTrackControl 未实现
      return fail("静音功能暂未实现。");
    }
    if (intent.kind === "unmute") {
      // TODO: setTrackControl 未实现
      return fail("取消静音功能暂未实现。");
    }

    // ── 场景导航 ────────────────────────────────────────────────────
    if (intent.kind === "next-scene" || intent.kind === "prev-scene" || intent.kind === "select-scene") {
      // TODO: 场景导航功能暂未实现
      return fail("场景导航功能暂未实现。");
    }

    // ── 字幕操作 ────────────────────────────────────────────────────
    if (intent.kind === "set-caption-text") {
      // Forward to Codex for caption text changes (requires knowing which caption)
      if (isMcpSession()) {
        try {
          const { sendMessageToCodex } = await import("../api");
          await sendMessageToCodex(text);
          return info("已将字幕修改指令发送给 Codex。");
        } catch { /* fall through */ }
      }
      return info("请先选中一条字幕，再使用「字幕改为：XXX」");
    }
    if (intent.kind === "set-caption-preset") {
      if (isMcpSession()) {
        try {
          const { sendMessageToCodex } = await import("../api");
          await sendMessageToCodex(text);
          return info(`已请求将字幕样式设为 ${intent.preset}。`);
        } catch { /* fall through */ }
      }
      return info(`字幕预设 ${intent.preset} 需要通过 Codex 执行。`);
    }

    // ── 导出/渲染 ──────────────────────────────────────────────────
    if (intent.kind === "export" || intent.kind === "render") {
      if (isMcpSession()) {
        try {
          const { sendMessageToCodex } = await import("../api");
          await sendMessageToCodex(text);
          return info(intent.kind === "export" ? "已向 Codex 发送导出请求。" : "已向 Codex 发送渲染请求。");
        } catch { /* fall through */ }
      }
      return info("导出/渲染需要连接 Codex 会话。");
    }

    // ── Fallback: forward to Codex MCP session if available ───────────
    if (isMcpSession()) {
      try {
        const { sendMessageToCodex } = await import("../api");
        await sendMessageToCodex(text);
        return info("已将指令发送给 Codex，请等待执行结果。");
      } catch (cause) {
        return fail(`Codex 执行失败：${cause instanceof Error ? cause.message : "未知错误"}`);
      }
    }
    return fail("无法解析该指令。试试：分割 / 播放 / 颜色红色 / 时长3秒 / 撤销 / 导出");
  }

  async function sendAIMessage() {
    if (!aiInput.trim() || aiBusy) return;
    const userText = aiInput.trim();
    addAIMessage("user", userText);
    setAiInput("");
    setAiBusy(true);
    try {
      const { reply, status } = await executeAICommand(userText);
      addAIMessage("assistant", reply, status);
    } catch (cause) {
      addAIMessage("assistant", `执行出错：${cause instanceof Error ? cause.message : "未知错误"}`, "error");
    } finally {
      setAiBusy(false);
    }
  }

  async function runQuickCommand(command: string) {
    if (aiBusy) return;
    addAIMessage("user", command);
    setAiBusy(true);
    try {
      const { reply, status } = await executeAICommand(command);
      addAIMessage("assistant", reply, status);
    } catch (cause) {
      addAIMessage("assistant", `执行出错：${cause instanceof Error ? cause.message : "未知错误"}`, "error");
    } finally {
      setAiBusy(false);
    }
  }

  // ChatPanel handles its own auto-scroll and input focus internally.

  if (loading) return <main className="artifact-workbench-state"><LoaderCircle className="spin" size={24} />正在打开视频工作台…</main>;
  if (!resolved) return <main className="artifact-workbench-state"><FileVideo size={28} /><strong>还没有可以编辑的视频项目</strong><span>请先打开一个已有 Kanvis 工程；也可以访问官网了解课程和服务。</span><button onClick={() => setMode("wizard")} type="button"><ChevronLeft size={14} />访问官网与课程</button>{error ? <em>{error}</em> : null}</main>;

  const artifact = resolved.artifact;
  const displayStatus = artifactStatusText(artifact);
  const hasStaleOutput = artifact.status === "preview-ready" && artifact.outputs.some((output) => output.kind === "video");
  const visibleLayers = artifact.editableLayers.filter((layer) => !layer.deleted);
  const selectedLayer = visibleLayers.find((layer) => layer.id === selectedLayerId);
  const videoSrc = videoOutputIndex >= 0 && !isMcpSession() ? `/api/artifact-output?index=${videoOutputIndex}` : null;
  // B12 修复:撤销/重做按钮要根据"待落盘 commit"动态判断。
  // 飞行中的 commit 落盘后会成为 history 的一条，所以飞行时按钮应当可点；
  // redo 在有 pending 时反而应该被禁用（redo 会把 pending 的状态搞乱）。
  const canUndo = Boolean(artifact.history.length) || pendingCommits > 0;
  const canRedo = Boolean(artifact.redoStack.length) && pendingCommits === 0;

  // ── Build grid template based on panel visibility ──────────────────
  const gridCols = !leftPanelVisible && !rightPanelVisible
    ? "0 minmax(0,1fr) 0"
    : !leftPanelVisible
      ? "0 minmax(0,1fr) 300px"
      : !rightPanelVisible
        ? "240px minmax(0,1fr) 0"
        : "240px minmax(440px,1fr) 300px";

  return (
    <main className={`artifact-workbench ${visibleLayers.length ? "has-layer-editor" : ""} ${leftPanelVisible ? "" : "left-collapsed"} ${rightPanelVisible ? "" : "right-collapsed"}`} style={{ gridTemplateColumns: gridCols }}>
      {/* ── Left: Resource Panel (JianYing style) ──────────────────── */}
      {leftPanelVisible ? (
        <aside className="resource-panel panel-surface">
          <nav className="resource-tabs" aria-label="资源面板">
            {RESOURCE_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  className={resourceTab === tab.id && (tab.id !== "ai" || aiPanelOpen) ? "active" : ""}
                  // B7 修复:tab 与 AI 面板的开关统一为"互斥单状态"——
                  // 切到任何非 AI tab 时自动关闭 AI 浮窗，避免两个面板同时显示
                  onClick={() => {
                    if (tab.id === "ai") {
                      setResourceTab("ai");
                      if (!aiPanelOpen) toggleAIPanel();
                    } else {
                      if (aiPanelOpen) toggleAIPanel();
                      setResourceTab(tab.id);
                    }
                  }}
                  type="button"
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="resource-content">
            {resourceTab === "media" ? <MediaPanel artifact={artifact} onAddLayer={handleAddLayer} /> : null}
            {resourceTab === "effects" ? <EffectsPanel artifact={artifact} currentFrame={currentFrame} onAddLayer={handleAddLayer} onInsertComplete={(layerId, nextFrame) => { setSelectedLayerIds([layerId]); setPlaying(false); setCurrentFrame(nextFrame); }} onSelectLayer={(id) => setSelectedLayerIds([id])} onResolved={(next) => { resolvedRef.current = next; setResolved(next); }} /> : null}
            {resourceTab === "templates" ? <TemplatesPanel artifact={artifact} onAddLayer={handleAddLayer} /> : null}
            {resourceTab === "layers" ? (
              <LayersPanel
                artifact={artifact}
                selectedLayerId={selectedLayerId}
                onSelect={(id) => setSelectedLayerIds(id ? [id] : [])}
                onCommit={commitLayer}
              />
            ) : null}
          </div>
          {/* Project info at bottom of resource panel */}
          <div className="resource-footer">
            <div className="resource-project-info">
              <FileVideo size={13} />
              <span>{artifact.artifactId}</span>
              <em className={`artifact-status status-${artifact.status}`}>{artifact.status === "failed" || hasStaleOutput ? <CircleAlert size={9} /> : <Check size={9} />}{displayStatus}</em>
            </div>
            <button aria-label="刷新视频项目" className="resource-refresh" onClick={() => void refresh()} type="button"><RefreshCw size={12} /></button>
          </div>
        </aside>
      ) : null}

      {/* ── Center: Preview + Playback ──────────────────────────────── */}
      <section className="artifact-preview-column">
        <div className="artifact-preview-toolbar">
          <div>
            <strong>视频预览</strong>
            <small>{artifact.engine} · {artifact.compositionId ?? "等待 composition"}</small>
          </div>
          <div className="preview-toolbar-actions">
            {/* Merged undo/redo — unified history */}
            <button aria-label="撤销" disabled={!canUndo} onClick={() => void history("undo")} title="撤销 (Ctrl+Z)" type="button"><Undo2 size={14} /></button>
            <button aria-label="重做" disabled={!canRedo} onClick={() => void history("redo")} title="重做 (Ctrl+Shift+Z)" type="button"><Redo2 size={14} /></button>
            <span className="toolbar-divider" />
            <button aria-label="键盘快捷键" className="shortcut-help-btn" onClick={() => setShowShortcuts((v) => !v)} title="快捷键" type="button"><SlidersHorizontal size={13} /></button>
          </div>
          <span className="preview-status-badge">{displayStatus}</span>
        </div>
        <div className="artifact-preview-well">
          {visibleLayers.length ? <ArtifactCanvas artifact={artifact} assets={project.assets} videoSrc={videoSrc} previewUrl={previewUrl} selectedLayerId={selectedLayerId} selectedLayerIds={selectedLayerIds} onSelect={(id) => setSelectedLayerIds(id ? [id] : [])} onSelectMany={setSelectedLayerIds} onCommit={commitLayer} currentFrame={currentFrame} playing={playing} previewDraft={previewDraft} captions={project.captions} onCaptionCommit={commitCaption} onTimeChange={setCurrentFrame} onPlayingChange={setPlaying} hoverPreviewFrame={hoverPreviewFrame} /> : videoSrc ? <video controls preload="metadata" src={videoSrc} /> : (
            <div className="artifact-preview-placeholder"><span><FileVideo size={28} /></span><strong>{artifact.status === "rendered" ? "视频已经生成" : hasStaleOutput ? "当前修改尚未导出" : artifact.status === "preview-ready" ? "项目已准备好预览" : statusLabels[artifact.status]}</strong><p>{isMcpSession() ? "Codex 内嵌播放器资源桥将在视频输出验证后显示；当前可继续调整声明参数和导出。" : hasStaleOutput ? "实时预览是当前版本；左侧输出文件仍是上一次成片。" : "完成导出后将在这里播放 MP4。"}</p>{artifact.error ? <em>{artifact.error.message}<br />{artifact.error.recovery}</em> : null}</div>
          )}
        </div>
        <div className="artifact-preview-footer">
          <span>项目源保持 HyperFrames 原生格式</span>
          {!isMcpSession() && artifact.capabilities.preview ? <button disabled={previewing} onClick={() => previewUrl ? setPreviewUrl("") : void openPreview()} type="button">{previewing ? "启动中…" : previewUrl ? "切换成片播放" : "启动实时特效预览"}</button> : <span>参数修改不消耗 AI 额度</span>}
        </div>
      </section>

      {/* ── Right: Inspector Panel (context-sensitive) ──────────────── */}
      {rightPanelVisible ? (
        <aside className="artifact-parameter-panel panel-surface">
          <div className="workbench-panel-heading">
            <div className="inspector-tabs">
              <button className={inspectorMode === "layer" ? "active" : ""} disabled={!visibleLayers.length} onClick={() => setInspectorMode("layer")} type="button">属性</button>
              <button className={inspectorMode === "project" ? "active" : ""} onClick={() => setInspectorMode("project")} type="button">项目</button>
              <button className={inspectorMode === "history" ? "active" : ""} onClick={() => setInspectorMode("history")} type="button"><History size={12} /></button>
            </div>
          </div>
          <div className="artifact-parameter-scroll">
            {inspectorMode === "layer" && visibleLayers.length ? (
              <ArtifactInspector artifact={artifact} layer={selectedLayer} selectedLayerCount={selectedLayerIds.length} onDraft={previewLayerDraft} onCommit={commitLayer} />
            ) : inspectorMode === "project" ? (
              <ProjectInspector artifact={artifact} hasStaleOutput={hasStaleOutput} />
            ) : inspectorMode === "history" ? (
              <HistoryPanel artifact={artifact} />
            ) : visibleLayers.length ? (
              <ArtifactInspector artifact={artifact} layer={selectedLayer} selectedLayerCount={selectedLayerIds.length} onDraft={previewLayerDraft} onCommit={commitLayer} />
            ) : artifact.capabilities.editableParameters.length ? (
              artifact.capabilities.editableParameters.map((parameter) => <ParameterControl key={parameter.id} parameter={parameter} onCommit={(value) => commit(parameter, value)} />)
            ) : (
              <div className="artifact-no-parameters"><SlidersHorizontal size={24} /><strong>这个项目没有声明可编辑参数</strong><span>Kanvis 不会猜测或反向解析引擎源码。</span></div>
            )}
            {error ? <div className="artifact-edit-error"><CircleAlert size={13} />{error}</div> : null}
          </div>
          <div className="artifact-parameter-note"><RotateCcw size={12} />所有修改都有独立 revision，可撤销和重做。</div>
        </aside>
      ) : null}

      {/* ── Bottom: Timeline ────────────────────────────────────────── */}
      {visibleLayers.length ? (
        <ArtifactTimeline
          artifact={artifact}
          selectedLayerIds={selectedLayerIds}
          currentFrame={currentFrame}
          onSelectLayers={setSelectedLayerIds}
          onSeek={(frame) => { setPlaying(false); setCurrentFrame(frame); }}
          onCommit={commitLayer}
          onSplit={splitLayer}
          onDelete={deleteLayer}
          playing={playing}
          onPlayingChange={setPlaying}
          onHoverPreview={onHoverPreview}
        />
      ) : null}

      {/* ── AI Assistant Panel (ChatPanel component) ────────────────── */}
      {aiPanelOpen ? (
        <ChatPanel
          messages={aiMessages}
          busy={aiBusy}
          input={aiInput}
          onInputChange={setAiInput}
          onSend={() => void sendAIMessage()}
          onQuickCommand={(cmd) => void runQuickCommand(cmd)}
          onClear={() => clearAIMessages()}
          onClose={() => toggleAIPanel()}
          {...(selectedLayer?.name ? { selectedLayerName: selectedLayer.name } : {})}
          sessionLabel={isMcpSession() ? "Codex 联动" : "本地指令"}
          hasSelection={selectedLayerIds.length > 0}
        />
      ) : null}

      {/* ── Operation Toast Notifications ──────────────────────────── */}
      <OperationToast />

      {/* ── Shortcut Help Overlay ───────────────────────────────────── */}
      {showShortcuts ? (
        <div className="shortcut-overlay" onClick={() => setShowShortcuts(false)}>
          <div className="shortcut-panel" onClick={(e) => e.stopPropagation()}>
            <header><strong>键盘快捷键</strong><button onClick={() => setShowShortcuts(false)} type="button">✕</button></header>
            <div className="shortcut-grid">
              {SHORTCUT_HELP_GROUPS.map((group) => (
                <div key={group.title} className="shortcut-group">
                  <span className="shortcut-group-title">{group.title}</span>
                  {group.items.map((item) => {
                    const key = SHORTCUT_LABELS[item.action] ?? item.action;
                    return (
                      <div key={item.action} className="shortcut-item">
                        <span className="shortcut-label">{item.label}</span>
                        <kbd>{key}</kbd>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

// ── Resource Panel Sub-components ────────────────────────────────────

function MediaPanel({ artifact, onAddLayer }: { artifact: VisualArtifact; onAddLayer: (layer: Record<string, unknown>) => Promise<boolean> }) {
  const project = useEditorStore((state) => state.project);
  const refreshProject = useEditorStore((state) => state.load);
  const pushToast = useEditorStore((state) => state.pushToast);
  const commitProject = useEditorStore((state) => state.commit);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const otherInputRef = useRef<HTMLInputElement>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const outputs = artifact.outputs;
  const canvas = artifact.canvas ?? { width: 1080, height: 1920, fps: 30, durationFrames: 900 };

  async function importAsset(file: File) {
    const kind = file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(file.name)
      ? "video" : file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name) ? "audio" : "image";
    setUploading(true);
    try {
      const result = await uploadAsset({ file, kind });
      await refreshProject(true);
      const fullCanvas = kind !== "audio";
      const added = await onAddLayer({
        id: `layer-${result.asset.id}`,
        assetId: result.asset.id,
        name: result.asset.name,
        kind,
        startFrame: 0,
        durationFrames: kind === "image" ? Math.min(canvas.durationFrames, canvas.fps * 5) : canvas.durationFrames,
        x: 0,
        y: 0,
        width: fullCanvas ? canvas.width : canvas.width,
        height: fullCanvas ? canvas.height : 80,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
      });
      pushToast(added ? `已导入并添加到时间线：${file.name}` : `素材已导入：${file.name}`, added ? "success" : "info");
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "素材导入失败", "error");
    } finally {
      setUploading(false);
      if (videoInputRef.current) videoInputRef.current.value = "";
      if (otherInputRef.current) otherInputRef.current.value = "";
    }
  }

  async function importSrt(file: File) {
    try {
      const sceneId = project.scenes[0]?.id ?? project.captions[0]?.sceneId;
      if (!sceneId) throw new Error("项目还没有可承载字幕的场景");
      const captions = parseSrt(await file.text(), sceneId);
      const existingIds = new Set(project.captions.map((caption) => caption.id));
      const operations = captions.map((caption, index): ProjectOperation => {
        let id = caption.id; let suffix = 1;
        while (existingIds.has(id)) id = `${caption.id}-${suffix++}`;
        existingIds.add(id);
        const next = { ...caption, id };
        return { type: "caption.restore", captionId: id, caption: next, index: project.captions.length + index };
      });
      const saved = await commitProject(operations, `导入字幕：${file.name}`);
      pushToast(saved ? `已导入 ${captions.length} 条字幕` : "字幕导入失败", saved ? "success" : "error");
    } catch (error) { pushToast(error instanceof Error ? error.message : "字幕导入失败", "error"); }
    finally { if (srtInputRef.current) srtInputRef.current.value = ""; }
  }

  return (
    <div className="resource-section">
      <div className="resource-section-header"><span>项目素材</span><small>{project.assets.length} 个素材</small></div>
      <div className="resource-import-actions">
        <button disabled={uploading} onClick={() => videoInputRef.current?.click()} type="button"><Upload size={14} />{uploading ? "导入中…" : "导入视频"}</button>
        <button disabled={uploading} onClick={() => otherInputRef.current?.click()} type="button">图片 / 音频</button>
        <button disabled={uploading} onClick={() => srtInputRef.current?.click()} type="button"><Captions size={14} />导入 SRT</button>
        <input accept="video/mp4,video/quicktime,video/webm,.m4v" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importAsset(file); }} ref={videoInputRef} type="file" />
        <input accept="image/png,image/jpeg,image/webp,image/gif,audio/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importAsset(file); }} ref={otherInputRef} type="file" />
        <input accept=".srt,application/x-subrip,text/plain" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importSrt(file); }} ref={srtInputRef} type="file" />
      </div>
      {project.assets.length ? project.assets.map((asset) => (
        <div className="resource-media-item" key={asset.id}>
          <span className="resource-media-icon">{asset.kind === "video" ? <FileVideo size={15} /> : asset.kind === "audio" ? <Library size={15} /> : <Folder size={15} />}</span>
          <div className="resource-media-info"><strong>{asset.name}</strong><small>{asset.kind}</small></div>
          <button className="resource-media-add" onClick={() => void onAddLayer({ id: `layer-${asset.id}-${Date.now()}`, assetId: asset.id, name: asset.name, kind: asset.kind, startFrame: 0, durationFrames: asset.kind === "image" ? Math.min(canvas.durationFrames, canvas.fps * 5) : canvas.durationFrames, x: 0, y: 0, width: canvas.width, height: asset.kind === "audio" ? 80 : canvas.height, rotation: 0, opacity: 1, visible: true, locked: false })} title="添加到时间线" type="button">+</button>
        </div>
      )) : <div className="resource-empty"><span>还没有素材</span><small>点击“导入视频”开始剪辑</small></div>}
      {outputs.length ? <><div className="resource-section-header resource-output-heading"><span>导出文件</span><small>{outputs.length}</small></div>{outputs.map((output, index) => (
        <div className="resource-media-item" key={`${output.kind}-${index}`}>
          <span className="resource-media-icon">{output.kind === "captions" ? <Captions size={15} /> : output.kind === "video" ? <FileVideo size={15} /> : <Folder size={15} />}</span>
          <div className="resource-media-info">
            <strong>{output.relativePath.split(/[\\/]/).at(-1)}</strong>
            <small>{output.kind}</small>
          </div>
        </div>
      ))}</> : null}
    </div>
  );
}

function MotionShowcaseStage({ componentId, defaultProps, durationFrames, category }: { componentId: string; defaultProps: Record<string, unknown>; durationFrames: number; category: string }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    setFrame(0);
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setFrame((value) => (value + 3) % Math.max(1, durationFrames)), 100);
    return () => window.clearInterval(timer);
  }, [componentId, durationFrames]);

  return <div className={`effect-showcase-stage demo-${category}`} dangerouslySetInnerHTML={{ __html: renderMotionComponentSvg({ componentId, props: defaultProps, frame, width: 640, height: 360 }) }} />;
}

function EffectsPanel({ artifact, currentFrame, onAddLayer, onInsertComplete, onResolved, onSelectLayer }: { artifact: VisualArtifact; currentFrame: number; onAddLayer: (layer: Record<string, unknown>) => Promise<boolean>; onInsertComplete: (layerId: string, nextFrame: number) => void; onResolved: (resolved: ResolvedArtifactClient) => void; onSelectLayer: (id: string) => void }) {
  const project = useEditorStore((state) => state.project);
  const [importResult, setImportResult] = useState("");
  const [remotionPath, setRemotionPath] = useState("");
  const [remotionStatus, setRemotionStatus] = useState("");
  const [remotionInspection, setRemotionInspection] = useState<RemotionInspectionClient | null>(null);
  const [remotionImporting, setRemotionImporting] = useState(false);
  const [aduPath, setAduPath] = useState("");
  const [aduTalkPath, setAduTalkPath] = useState("");
  const [aduBrief, setAduBrief] = useState("");
  const [aduStatus, setAduStatus] = useState("");
  const [aduBusy, setAduBusy] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("all");
  const [catalogPreviewId, setCatalogPreviewId] = useState(MOTION_CATALOG[0]?.id ?? "");
  const motionPackageInputRef = useRef<HTMLInputElement>(null);
  const canvas = artifact.canvas;
  const fps = canvas?.fps ?? 30;
  const width = canvas?.width ?? 1080;
  const height = canvas?.height ?? 1920;
  const layout = width > height ? "landscape" : "portrait";
  const knownAssetIds = useMemo(() => new Set(project.assets.map((asset) => asset.id)), [project.assets]);
  const qualityIssues = useMemo(() => lintComposition(artifact, knownAssetIds), [artifact, knownAssetIds]);
  const [showQualityIssues, setShowQualityIssues] = useState(false);

  async function ignoreQualityIssue(rule: string, layerId?: string) {
    try {
      const next = await setArtifactQualityIssueIgnored(artifact.editRevision, qualityIssueKey({ rule, ...(layerId ? { layerId } : {}) }), true);
      onResolved(next);
      setImportResult("已忽略该项检查，决定已保存到工程。");
    } catch (error) {
      setImportResult(error instanceof Error ? error.message : "保存忽略决定失败");
    }
  }

  async function restoreQualityIssues() {
    let revision = artifact.editRevision;
    let latest: ResolvedArtifactClient | null = null;
    for (const issueKey of artifact.ignoredQualityIssues ?? []) {
      latest = await setArtifactQualityIssueIgnored(revision, issueKey, false);
      revision = latest.artifact.editRevision;
    }
    if (latest) onResolved(latest);
    setImportResult("已恢复所有被忽略的体检项。");
  }

  async function importMotionPackage(file: File) {
    try {
      const source = await file.text();
      const pkg = parseMotionPackage(source);
      const knownComponents = new Set(MOTION_CATALOG.map((item) => item.id));
      const unsupported = pkg.components.filter((item) => !knownComponents.has(item.id));
      if (unsupported.length) {
        throw new Error(`当前版本还不能执行包内源码；请使用已注册组件：${unsupported.slice(0, 3).map((item) => item.name).join("、")}${unsupported.length > 3 ? "…" : ""}`);
      }
      const registered = await registerMotionPackageVersion(artifact.editRevision, pkg.name, source);
      onResolved(registered.artifact);
      const layers = motionPackageToLayers(pkg, { width, height, fps }, registered.versionId);
      let imported = 0;
      for (const layer of layers) {
        if (await onAddLayer(layer)) imported += 1;
        else break;
      }
      setImportResult(imported === layers.length ? `已导入「${pkg.name}」：${imported} 个可编辑动效` : `导入中断：已写入 ${imported}/${layers.length} 个动效`);
    } catch (error) {
      setImportResult(error instanceof Error ? error.message : "动效包导入失败");
    } finally {
      if (motionPackageInputRef.current) motionPackageInputRef.current.value = "";
    }
  }

  async function restoreMotionPackage(versionId: string) {
    const version = artifact.motionPackageVersions?.find((item) => item.id === versionId);
    if (!version) return;
    try {
      const pkg = parseMotionPackage(version.payload);
      let revision = artifact.editRevision;
      let latest: ResolvedArtifactClient | null = null;
      const oldLayers = artifact.editableLayers.filter((layer) => !layer.deleted && layer.motionProps?._packageName === pkg.name);
      for (const layer of oldLayers) {
        latest = await deleteArtifactLayer(revision, layer.id);
        revision = latest.artifact.editRevision;
      }
      const layers = motionPackageToLayers(pkg, { width, height, fps }, version.id);
      for (const layer of layers) {
        latest = await addArtifactLayer(revision, layer);
        revision = latest.artifact.editRevision;
      }
      if (latest) onResolved(latest);
      setImportResult(`已恢复「${pkg.name}」版本 ${version.sourceHash.slice(0, 8)}，替换 ${oldLayers.length} 个旧图层。`);
    } catch (error) {
      setImportResult(error instanceof Error ? error.message : "动效包版本恢复失败");
    }
  }

  async function inspectRemotionSource() {
    if (!remotionPath.trim()) return;
    setRemotionStatus("正在静态检查 Remotion 工程…");
    try {
      const inspection = await inspectRemotionProject(remotionPath.trim());
      setRemotionInspection(inspection);
      const mode = inspection.level === "native" ? "可原生转译" : inspection.level === "hosted" ? "需隔离运行" : "建议转为媒体";
      setRemotionStatus(`${mode} · ${inspection.components.length || 1} 个组件 · ${inspection.nextStep}`);
    } catch (error) {
      setRemotionInspection(null);
      setRemotionStatus(error instanceof Error ? error.message : "Remotion 工程检查失败");
    }
  }

  async function checkAduRuntime() {
    setAduBusy(true); setAduStatus("正在检查阿杜 Skill 真实运行环境…");
    try {
      const result = await probeAduSkill();
      setAduStatus(result.available ? `已就绪 ${result.version ?? ""} · 竖屏 ${result.portraitGroups ?? 54} 组 · 横屏 ${result.landscapeGroups ?? 47} 组` : (result.error ?? "Skill 不可用"));
    } catch (error) { setAduStatus(error instanceof Error ? error.message : "Skill 检查失败"); }
    finally { setAduBusy(false); }
  }

  async function importAduSource() {
    if (!aduPath.trim()) return;
    setAduBusy(true); setAduStatus("正在保留源工程并接入时间线…");
    try {
      const result = await importAduProject(aduPath.trim());
      onResolved(result.artifact);
      setAduStatus(`${result.alreadyImported ? "该阿杜工程已经在时间线中" : "已导入阿杜动效工程"} · 源码版本 ${result.sourceHash.slice(0, 12)} · 可调时间/位置/尺寸/透明度`);
    } catch (error) { setAduStatus(error instanceof Error ? error.message : "阿杜动效工程导入失败"); }
    finally { setAduBusy(false); }
  }

  async function createAduMotion() {
    if (!aduBrief.trim() || !aduTalkPath.trim()) return;
    setAduBusy(true); setAduStatus("阿杜 Skill 正在自动规划、生成、渲染并回导…");
    try {
      const result = await generateAduProject({ brief: aduBrief.trim(), talkPath: aduTalkPath.trim(), layout });
      onResolved(result.artifact);
      setAduStatus(`已生成并回导 · 资产 ${result.assetId} · 源工程 ${result.sourceHash.slice(0, 12)}`);
    } catch (error) { setAduStatus(error instanceof Error ? error.message : "阿杜动效生成失败"); }
    finally { setAduBusy(false); }
  }

  async function importRemotionMedia() {
    const entryPoint = remotionInspection?.entryPoints[0];
    const compositionId = remotionInspection?.components[0]?.id;
    if (!entryPoint || !compositionId) return;
    setRemotionImporting(true);
    setRemotionStatus("正在由 Remotion 渲染并导入为可剪辑媒体…");
    try {
      const result = await importRemotionAsMedia(remotionPath.trim(), entryPoint, compositionId);
      onResolved(result.artifact);
      setRemotionStatus(`已导入 ${compositionId} · Media 级 · 可修改时间、位置、尺寸、透明度和特效`);
    } catch (error) {
      setRemotionStatus(error instanceof Error ? error.message : "Remotion 媒体导入失败");
    } finally {
      setRemotionImporting(false);
    }
  }

  async function importRemotionProtocol() {
    if (!remotionInspection?.protocolComponents.length) return;
    setRemotionImporting(true);
    setRemotionStatus("正在保存 TSX 源工程、参数 Schema 和时间线…");
    try {
      const result = await importRemotionNative(remotionPath.trim());
      onResolved(result.artifact);
      setRemotionStatus(`原生协议导入完成 · 新增 ${result.instanceCount} 个实例${result.alreadyImportedCount ? ` · 已跳过 ${result.alreadyImportedCount} 个重复实例` : ""}${result.skippedOutOfRangeCount ? ` · ${result.skippedOutOfRangeCount} 个超出当前画布时长未导入` : ""} · 源码版本 ${result.sourceHash}`);
    } catch (error) {
      setRemotionStatus(error instanceof Error ? error.message : "Remotion TSX 原生导入失败");
    } finally { setRemotionImporting(false); }
  }

  async function verifyRemotionNativeRuntime() {
    const componentId = remotionInspection?.protocolComponents[0]?.id;
    if (!componentId) return;
    setRemotionImporting(true); setRemotionStatus(`正在用 Remotion 真实运行时渲染 ${componentId}…`);
    try {
      const result = await renderRemotionNativePreview(remotionPath.trim(), componentId);
      setRemotionStatus(`原生 TSX 渲染验证通过 · ${result.componentId} · 已生成可预览资产 ${result.assetId}`);
    } catch (error) { setRemotionStatus(error instanceof Error ? error.message : "原生 TSX 渲染验证失败"); }
    finally { setRemotionImporting(false); }
  }

  async function exportRemotionProject() {
    try {
      const result = await exportRemotionRoundtrip();
      setRemotionStatus(`已导出AI可回编工程 · ${result.sourceCount} 个源码包 · ${result.instanceCount} 个实例 · ${result.exportDir}`);
    } catch (error) { setRemotionStatus(error instanceof Error ? error.message : "TSX 工程导出失败"); }
  }

  async function addCatalogComponent(componentId: string) {
    const item = MOTION_CATALOG.find((c) => c.id === componentId);
    if (!item) return;
    const isScene = item.source === "external-motion-pack";
    if (isScene && !item.layouts?.includes(layout)) {
      setImportResult(`当前${layout === "portrait" ? "竖屏" : "横屏"}画布不支持「${item.name}」`);
      return;
    }
    const existingEffectCount = artifact.editableLayers.filter((l) => !l.deleted && !["caption", "video", "audio", "image"].includes(l.kind)).length;
    const canvasDuration = artifact.canvas?.durationFrames ?? Math.round(fps * 30);
    const startFrame = Math.max(0, Math.min(currentFrame, canvasDuration - 1));
    const requestedDuration = item.durationFrames ?? Math.round(fps * 3);
    const durationFrames = Math.min(requestedDuration, canvasDuration - startFrame);
    if (durationFrames < Math.max(3, Math.round(fps * .5))) {
      setImportResult("播放头已接近工程末尾，请先把播放头移到有空余时长的位置再加入动效。");
      setTimeout(() => setImportResult(""), 4000);
      return;
    }
    const layerId = `motion-${componentId.replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase()}-${Date.now().toString(36)}`;
    const layer = {
      id: layerId,
      name: item.name,
      kind: "motion-component",
      text: typeof item.defaultProps.title === "string" ? item.defaultProps.title : item.name,
      startFrame,
      durationFrames,
      x: isScene ? 0 : Math.round(width * 0.15),
      y: isScene ? 0 : Math.round(height * (0.15 + existingEffectCount * 0.12)),
      width: isScene ? width : Math.round(width * 0.7),
      height: isScene ? height : Math.round(height * 0.18),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      componentId,
      motionProps: {
        ...item.defaultProps,
        ...(isScene ? {
          _sceneId: item.sceneId,
          _layout: layout,
          _sourceVersion: item.sourceVersion,
          _selection: item.selectionByLayout?.[layout],
          _status: item.statusByLayout?.[layout],
          _entryMode: item.entryMode,
          _requiresPrevious: item.requiresPrevious,
          _requiresNext: item.requiresNext,
        } : {}),
      },
      backgroundOpacity: isScene ? 0 : 0.82,
    };
    const ok = await onAddLayer(layer);
    if (ok) {
      setImportResult(`已在播放头位置添加「${item.name}」；播放头已移到片段末尾。`);
      onInsertComplete(layerId, Math.min(canvasDuration - 1, startFrame + durationFrames));
    }
    setTimeout(() => setImportResult(""), 3000);
  }

  async function arrangeCaptionsWithAI() {
    if (!project.captions.length) {
      setImportResult("请先在“素材”中导入 SRT 字幕。");
      return;
    }
    setImportResult("AI 正在理解字幕语义并编排动效…");
    const planned = await planSemanticCaptions(project.captions, fps).catch((error) => {
      setImportResult(error instanceof Error ? error.message : "AI 语义编排失败");
      return null;
    });
    if (!planned) return;
    const suggestions = planned.suggestions;
    if (!suggestions.length) {
      setImportResult("当前字幕未识别到适合自动编排的数据、步骤、对比、问题或金句。");
      return;
    }
    let imported = 0;
    for (const [index, suggestion] of suggestions.entries()) {
      const item = MOTION_CATALOG.find((entry) => entry.id === suggestion.componentId);
      if (!item) continue;
      const ok = await onAddLayer({
        id: `ai-caption-${suggestion.captionId.replace(/[^a-zA-Z0-9_-]/g, "-")}-${Date.now().toString(36)}-${index}`,
        name: `AI · ${item.name}`,
        kind: "motion-component",
        text: String(suggestion.props.title ?? item.name),
        startFrame: suggestion.startFrame,
        durationFrames: suggestion.durationFrames,
        x: Math.round(width * 0.12), y: Math.round(height * 0.16), width: Math.round(width * 0.76), height: Math.round(height * 0.2),
        rotation: 0, opacity: 1, visible: true, locked: false, componentId: item.id, backgroundOpacity: 0.82,
        motionProps: { ...item.defaultProps, ...suggestion.props, _aiReason: suggestion.reason, _aiConfidence: suggestion.confidence, _alternatives: suggestion.alternatives, _captionId: suggestion.captionId },
      });
      if (!ok) break;
      imported += 1;
    }
    setImportResult(`AI 语义编排完成：${planned.provider === "model" ? `模型 ${planned.model ?? "AI"}` : "本地规则引擎"} · 已添加 ${imported}/${suggestions.length} 个可编辑动效。${planned.warning ? ` ${planned.warning}` : ""}`);
  }

  // 按风格分组；场景目录与普通内置组件共用中立合同。
  const categories = useMemo(() => {
    const map = new Map<string, typeof MOTION_CATALOG>();
    const query = catalogSearch.trim().toLocaleLowerCase();
    for (const item of MOTION_CATALOG) {
      if (item.source === "external-motion-pack" && !item.layouts?.includes(layout)) continue;
      if (catalogCategory !== "all" && item.category !== catalogCategory) continue;
      if (query && !`${item.id} ${item.name} ${item.description} ${item.category}`.toLocaleLowerCase().includes(query)) continue;
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [catalogCategory, catalogSearch, layout]);

  const categoryLabels: Record<string, string> = {
    text: "文字动效",
    metric: "数据动效",
    chart: "图表动效",
    structure: "结构动效",
    brand: "品牌动效",
    "01-A": "原片节奏", "01-B": "连续形变", "01-C": "纵深舞台", "01-D": "杂志分屏", "01-E": "节拍字效",
    "02-A": "纸面天平", "02-B": "纸面聚合", "03-A": "多屏展陈", "04-A": "仪器台演示", "05-A": "角色与物件接力", "06-A": "活力色彩",
  };

  const visibleSceneCount = MOTION_CATALOG.filter((item) => item.source === "external-motion-pack" && item.layouts?.includes(layout)).length;
  const visibleCatalogItems = categories.flatMap(([, items]) => items);
  const previewItem = visibleCatalogItems.find((item) => item.id === catalogPreviewId) ?? visibleCatalogItems[0] ?? MOTION_CATALOG[0];

  useEffect(() => {
    if (previewItem && previewItem.id !== catalogPreviewId) setCatalogPreviewId(previewItem.id);
  }, [catalogPreviewId, previewItem]);

  return (
    <div className="resource-section effects-panel">
      <div className="resource-section-header">
        <span>智能动效场景</span>
        <small>{visibleSceneCount} 个 · {layout === "portrait" ? "竖屏" : "横屏"}</small>
      </div>
      <button className={`composition-check ${qualityIssues.length ? "has-issues" : "ok"}`} onClick={() => setShowQualityIssues((value) => !value)} type="button">
        <Check size={14} /><span><strong>工程体检</strong><small>{qualityIssues.length ? `${qualityIssues.length} 项需要处理` : "当前未发现阻断问题"}</small></span>
      </button>
      {showQualityIssues ? <div className="quality-issue-list">
        {qualityIssues.length ? qualityIssues.map((issue) => <div className={`quality-issue ${issue.level}`} key={qualityIssueKey(issue)}>
          <span><strong>{issue.level === "error" ? "必修" : "建议"}</strong><small>{issue.message}</small></span>
          {issue.layerId ? <button onClick={() => onSelectLayer(issue.layerId!)} type="button">定位</button> : null}
          <button onClick={() => void ignoreQualityIssue(issue.rule, issue.layerId)} type="button">忽略并记住</button>
        </div>) : <small>工程体检通过。</small>}
        {(artifact.ignoredQualityIssues?.length ?? 0) > 0 ? <button className="quality-restore" onClick={() => void restoreQualityIssues()} type="button">恢复 {artifact.ignoredQualityIssues?.length ?? 0} 项已忽略检查</button> : null}
      </div> : null}
      <input
        accept=".json,.kanvis-motion.json,application/json"
        aria-label="选择 AI 动效包"
        hidden
        onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void importMotionPackage(file); }}
        ref={motionPackageInputRef}
        type="file"
      />
      <button className="effect-package-import" onClick={() => motionPackageInputRef.current?.click()} type="button">
        <Upload size={13} />
        <span><strong>导入 AI 动效包</strong><small>安全 JSON · 导入后可改时间、位置和参数</small></span>
      </button>
      <button className="effect-package-import semantic-arrange-button" onClick={() => void arrangeCaptionsWithAI()} type="button">
        <Wand2 size={13} />
        <span><strong>AI 语义字幕编排</strong><small>分析 {project.captions.length} 条字幕 · 自动生成可编辑动效时间线</small></span>
      </button>
      {(artifact.motionPackageVersions?.length ?? 0) > 0 ? <div className="motion-version-history">
        <div className="resource-section-header"><span>动效包版本</span><small>{artifact.motionPackageVersions?.length ?? 0} 版</small></div>
        {[...(artifact.motionPackageVersions ?? [])].reverse().map((version) => <div className="motion-version-row" key={version.id}>
          <span><strong>{version.name}</strong><small>{version.sourceHash.slice(0, 8)} · {new Date(version.importedAt).toLocaleString()}</small></span>
          <button onClick={() => void restoreMotionPackage(version.id)} type="button">恢复此版</button>
        </div>)}
      </div> : null}
      <div className="remotion-inspector">
        <strong>接入 Remotion 工程</strong>
        <small>先只读检查；确认后可调用该工程自带的 Remotion 渲染器，以 Media 级导入当前时间线。</small>
        <div>
          <input aria-label="Remotion 工程目录" onChange={(event) => setRemotionPath(event.target.value)} placeholder="粘贴 Remotion 工程目录" value={remotionPath} />
          <button disabled={!remotionPath.trim() || isMcpSession()} onClick={() => void inspectRemotionSource()} type="button">检查</button>
        </div>
        {remotionInspection?.protocolComponents.length ? <button disabled={remotionImporting} onClick={() => void importRemotionProtocol()} type="button">{remotionImporting ? "导入中…" : `原生导入 ${remotionInspection.protocolComponents.length} 个 TSX 组件`}</button> : null}
        {remotionInspection?.protocolComponents.some((component) => component.sourceFile) ? <button disabled={remotionImporting} onClick={() => void verifyRemotionNativeRuntime()} type="button">原生 TSX 真实渲染验证</button> : null}
        {remotionInspection?.entryPoints.length && remotionInspection.components.length ? <button disabled={remotionImporting} onClick={() => void importRemotionMedia()} type="button">{remotionImporting ? "渲染导入中…" : `压平为视频（可选）· ${remotionInspection.components[0]?.id}`}</button> : null}
        {artifact.editableLayers.some((layer) => !layer.deleted && layer.motionProps?._runtime === "remotion-tsx") ? <button disabled={remotionImporting} onClick={() => void exportRemotionProject()} type="button">导出AI可回编 TSX 工程</button> : null}
        {remotionStatus ? <small className="remotion-inspector-status">{remotionStatus}</small> : null}
      </div>
      <div className="remotion-inspector adu-inspector">
        <strong>AI 动效 Skill</strong>
        <small>直接调用本地动效 Skill，保留 HTML/CSS/SVG 源工程；也可导入已生成的工程继续微调。</small>
        <button disabled={aduBusy || isMcpSession()} onClick={() => void checkAduRuntime()} type="button">检查 Skill 环境</button>
        <div><input aria-label="AI 动效工程目录" onChange={(event) => setAduPath(event.target.value)} placeholder="粘贴已生成的动效工程目录" value={aduPath} /><button disabled={aduBusy || !aduPath.trim()} onClick={() => void importAduSource()} type="button">导入源工程</button></div>
        <textarea aria-label="AI 动效需求" onChange={(event) => setAduBrief(event.target.value)} placeholder="输入动效需求、风格与节奏…" rows={3} value={aduBrief} />
        <input aria-label="口播视频路径" onChange={(event) => setAduTalkPath(event.target.value)} placeholder="口播视频本地路径" value={aduTalkPath} />
        <button disabled={aduBusy || !aduBrief.trim() || !aduTalkPath.trim()} onClick={() => void createAduMotion()} type="button">{aduBusy ? "处理中…" : "生成、渲染并回导"}</button>
        {aduStatus ? <small className="remotion-inspector-status">{aduStatus}</small> : null}
      </div>
      {importResult ? <div className="effect-import-result">{importResult}</div> : null}
      <div className="effect-import-hint">
        <small>目录版本 {MOTION_SCENE_PACK_VERSION}。独立场景可直接使用；组合场景会保留前后接续约束。</small>
      </div>

      <section className="overlay-editing-collections" aria-label="按剪辑任务选择特效组件">
        <div className="resource-section-header">
          <span>按剪辑任务选组件</span>
          <small>可编辑原生组件</small>
        </div>
        <p>先按用途选卡，再在上方预览；加入后可在时间线、画布和属性面板继续编辑。</p>
        <div className="overlay-editing-collection-list">
          {OVERLAY_EDITING_COLLECTIONS.map((collection) => {
            const items = collection.componentIds
              .map((componentId) => MOTION_CATALOG.find((item) => item.id === componentId))
              .filter((item): item is (typeof MOTION_CATALOG)[number] => Boolean(item));
            if (!items.length) return null;
            return <section className="overlay-editing-collection" key={collection.label}>
              <header><strong>{collection.label}</strong><small>{collection.description}</small></header>
              <div>
                {items.map((item) => <button
                  aria-label={`预览 ${item.name}`}
                  className={previewItem?.id === item.id ? "is-selected" : ""}
                  key={item.id}
                  onClick={() => setCatalogPreviewId(item.id)}
                  type="button"
                >
                  <span dangerouslySetInnerHTML={{ __html: renderMotionComponentSvg({ componentId: item.id, props: item.defaultProps, frame: 18, width: 180, height: 90 }) }} />
                  <b>{item.name}</b>
                </button>)}
              </div>
            </section>;
          })}
        </div>
      </section>

      <div className="resource-section-header"><span>动效目录</span><small>{MOTION_CATALOG.length} 个</small></div>
      <div className="effect-catalog-filters">
        <input className="effect-catalog-search" aria-label="搜索动效组件" onChange={(event) => setCatalogSearch(event.target.value)} placeholder="搜索名称、场景、组件 ID…" value={catalogSearch} />
        <select aria-label="筛选动效分类" onChange={(event) => setCatalogCategory(event.target.value)} value={catalogCategory}>
          <option value="all">全部分类</option>
          {[...new Set(MOTION_CATALOG.filter((item) => item.source !== "external-motion-pack" || item.layouts?.includes(layout)).map((item) => item.category))].map((category) => <option key={category} value={category}>{categoryLabels[category] ?? category}</option>)}
        </select>
      </div>
      {previewItem ? <section className="effect-showcase" aria-label="动效示例预览">
        <MotionShowcaseStage category={previewItem.category} componentId={previewItem.id} defaultProps={previewItem.defaultProps} durationFrames={previewItem.durationFrames ?? 90} />
        <div className="effect-showcase-heading">
          <span><small>{categoryLabels[previewItem.category] ?? previewItem.category}</small><strong>{previewItem.name}</strong></span>
          <span className="effect-showcase-badge">示例</span>
        </div>
        <p>{previewItem.description}</p>
        <div className="effect-showcase-tags">
          <span>{((previewItem.durationFrames ?? 90) / 30).toFixed(1)} 秒</span>
          <span>{Object.keys(previewItem.propsSchema).length} 个可调参数</span>
          <span>16:9 横屏演示</span>
          <span>{previewItem.layouts?.length ? `工程适配：${previewItem.layouts.map((value) => value === "portrait" ? "竖屏" : "横屏").join(" / ")}` : "工程适配：全画幅"}</span>
          <span>{previewItem.source === "external-motion-pack" ? "场景组件" : "原生组件"}</span>
        </div>
        <button className="effect-showcase-add" onClick={() => void addCatalogComponent(previewItem.id)} type="button">＋ 加入当前时间线</button>
      </section> : null}
      <div className="effects-catalog">
        {!categories.length ? <small className="effect-catalog-empty">没有匹配的动效组件。</small> : null}
        {categories.map(([category, items]) => (
          <div className="effect-category" key={category}>
            <div className="effect-category-label"><span>{categoryLabels[category] ?? category}</span><small>{items.length}</small></div>
            <div className="effect-category-grid">
              {items.map((item) => (
                <article
                  key={item.id}
                  className={`effect-catalog-card ${previewItem?.id === item.id ? "is-selected" : ""}`}
                  title={`${item.name} — ${item.description}`}
                >
                  <button className="effect-catalog-select" onClick={() => setCatalogPreviewId(item.id)} type="button">
                    <span className={`effect-catalog-demo demo-${item.category}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: renderMotionComponentSvg({ componentId: item.id, props: item.defaultProps, frame: 18, width: 320, height: 150 }) }} />
                    <span className="effect-catalog-name">{item.name}</span>
                    <span className="effect-catalog-desc">{item.description}</span>
                    <span className="effect-catalog-meta">{((item.durationFrames ?? 90) / 30).toFixed(1)}s · {Object.keys(item.propsSchema).length} 参数</span>
                  </button>
                  <div className="effect-catalog-actions">
                    {item.source === "external-motion-pack" ? <span className={`effect-catalog-status ${item.statusByLayout?.[layout] ?? "candidate"}`}>{item.statusByLayout?.[layout] === "stable" ? "稳定" : "候选"}{item.entryMode !== "independent" ? " · 组合" : ""}</span> : <span className="effect-catalog-status stable">原生</span>}
                    <button aria-label={`加入 ${item.name}`} onClick={() => void addCatalogComponent(item.id)} type="button">＋</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TemplatesPanel({ artifact, onAddLayer }: { artifact: VisualArtifact; onAddLayer: (layer: Record<string, unknown>) => Promise<boolean> }) {
  const pushToast = useEditorStore((state) => state.pushToast);
  const canvas = artifact.canvas ?? { width: 1080, height: 1920, fps: 30, durationFrames: 900 };
  const templates = [
    { id: "knowledge", name: "知识口播", description: "章节标题 + 核心数字 + 金句收尾", components: ["TitleReveal", "MetricFocus", "QuoteLockup"] },
    { id: "business", name: "商业分析", description: "人物条 + 左右对比 + 要点列表", components: ["LowerThird", "CompareSplit", "BulletStack"] },
    { id: "fast", name: "高能快剪", description: "关键词 + 计数器 + CTA", components: ["KeywordBurst", "CounterTicker", "EndLockup"] },
    { id: "tutorial", name: "教程步骤", description: "章节编号 + 三步流程 + 要点归纳", components: ["ChapterMarker", "StepFlow", "BulletStack"] },
    { id: "interview", name: "人物访谈", description: "人物条 + 字幕高亮 + 金句定格", components: ["LowerThird", "CaptionHighlight", "QuoteLockup"] },
    { id: "data", name: "数据解读", description: "核心指标 + 滚动计数 + 对比结论", components: ["MetricFocus", "CounterTicker", "CompareSplit"] },
    { id: "case", name: "案例拆解", description: "章节揭示 + 对比 + 结论金句", components: ["TitleReveal", "CompareSplit", "QuoteLockup"] },
    { id: "list", name: "清单口播", description: "关键词 + 要点列表 + 结尾卡", components: ["KeywordBurst", "BulletStack", "EndLockup"] },
    { id: "course", name: "课程导航", description: "章节标记 + 标题 + 步骤流", components: ["ChapterMarker", "TitleReveal", "StepFlow"] },
    { id: "quote", name: "金句节奏", description: "关键词 + 金句 + 收束 CTA", components: ["KeywordBurst", "QuoteLockup", "EndLockup"] },
    { id: "metric", name: "指标播报", description: "核心数字 + 计数器 + 要点", components: ["MetricFocus", "CounterTicker", "BulletStack"] },
    { id: "contrast", name: "观点对冲", description: "标题 + 左右对比 + 结论", components: ["TitleReveal", "CompareSplit", "EndLockup"] },
    { id: "caption", name: "字幕强调", description: "人物条 + 口播高亮 + 关键词", components: ["LowerThird", "CaptionHighlight", "KeywordBurst"] },
  ];
  async function applyTemplate(template: typeof templates[number]) {
    let added = 0;
    for (const [index, componentId] of template.components.entries()) {
      const item = MOTION_CATALOG.find((entry) => entry.id === componentId);
      if (!item) continue;
      const duration = item.durationFrames ?? canvas.fps * 3;
      const startFrame = Math.min(index * canvas.fps * 4, Math.max(0, canvas.durationFrames - duration));
      const ok = await onAddLayer({
        id: `template-${template.id}-${componentId.toLowerCase()}-${Date.now().toString(36)}-${index}`,
        name: item.name, kind: "motion-component", text: String(item.defaultProps.title ?? item.name),
        startFrame, durationFrames: Math.min(duration, canvas.durationFrames - startFrame),
        x: Math.round(canvas.width * .12), y: Math.round(canvas.height * (.14 + index * .2)),
        width: Math.round(canvas.width * .76), height: Math.round(canvas.height * .16),
        rotation: 0, opacity: 1, visible: true, locked: false, componentId,
        motionProps: item.defaultProps, backgroundOpacity: .84,
      });
      if (!ok) break;
      added += 1;
    }
    pushToast(added === template.components.length ? `已应用模板：${template.name}` : `模板已添加 ${added}/${template.components.length} 个组件`, added ? "success" : "error");
  }
  return (
    <div className="resource-section template-library">
      <div className="resource-section-header"><span>风格模板</span><small>{templates.length} 套</small></div>
      <div className="template-list">
        {templates.map((template) => <button key={template.id} onClick={() => void applyTemplate(template)} type="button">
          <span><Wand2 size={16} /></span><div><strong>{template.name}</strong><small>{template.description}</small></div><b>应用</b>
        </button>)}
      </div>
    </div>
  );
}

function LayersPanel({ artifact, selectedLayerId, onSelect, onCommit }: {
  artifact: VisualArtifact;
  selectedLayerId: string;
  onSelect: (id: string) => void;
  onCommit: (layerId: string, patch: EditableLayerPatch) => Promise<boolean>;
}) {
  const trackControls = useEditorStore((store) => store.trackControls);
  const setTrackControl = useEditorStore((store) => store.setTrackControl);
  const visibleLayers = artifact.editableLayers.filter((layer) => !layer.deleted);

  return (
    <div className="resource-section resource-layers">
      <div className="resource-section-header"><span>图层列表</span><small>{visibleLayers.length} 个图层</small></div>
      {visibleLayers.map((layer) => {
        const resolved = resolveTrackControls(layer.id, layer.kind, trackControls);
        const own = trackControls[layer.id] ?? { muted: false, hidden: false, solo: false, kind: layer.kind === "audio" ? "audio" as const : "visual" as const };
        const isHidden = resolved.hidden;
        return (
          <div
            className={`resource-layer-item ${layer.id === selectedLayerId ? "active" : ""}`}
            key={layer.id}
            onClick={() => onSelect(layer.id)}
            role="button"
            tabIndex={0}
          >
            <span className="layer-kind-badge" data-kind={layer.kind}>{layer.kind}</span>
            <span className="layer-name">{layer.name ?? layer.id}</span>
            <div className="layer-quick-controls">
              <button
                aria-label={isHidden ? "显示" : "隐藏"}
                className={`layer-ctrl-btn ${isHidden ? "active" : ""}`}
                // B4 修复:用 own.hidden（用户显式意图）而不是 isHidden（合并值），避免眼睛卡死
                onClick={(e) => { e.stopPropagation(); setTrackControl(layer.id, "hidden", !own.hidden, layer.kind); }}
                type="button"
              >{isHidden ? "🚫" : "👁"}</button>
              <button
                aria-label={layer.locked ? "解锁" : "锁定"}
                className={`layer-ctrl-btn ${layer.locked ? "active" : ""}`}
                onClick={(e) => { e.stopPropagation(); void onCommit(layer.id, { locked: !layer.locked }); }}
                type="button"
              >{layer.locked ? "🔒" : "🔓"}</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProjectInspector({ artifact, hasStaleOutput }: { artifact: VisualArtifact; hasStaleOutput: boolean }) {
  return (
    <div className="inspector-project">
      <div className="inspector-section">
        <div className="inspector-section-title">项目信息</div>
        <div className="inspector-row"><span>制作流程</span><strong>{artifact.workflowId}</strong></div>
        <div className="inspector-row"><span>制作模式</span><strong>{modeLabels[artifact.mode]}</strong></div>
        <div className="inspector-row"><span>源 revision</span><strong>{artifact.sourceRevision}</strong></div>
        <div className="inspector-row"><span>编辑 revision</span><strong>{artifact.editRevision}</strong></div>
        <div className="inspector-row"><span>Composition</span><strong>{artifact.compositionId ?? "未声明"}</strong></div>
        <div className="inspector-row"><span>引擎</span><strong>{artifact.engine}</strong></div>
      </div>
      <div className="inspector-section">
        <div className="inspector-section-title">{hasStaleOutput ? "上次导出（当前修改尚未导出）" : "输出文件"}</div>
        {artifact.outputs.length ? artifact.outputs.map((output, index) => (
          <div className="inspector-row" key={`${output.kind}-${index}`}>
            <span>{output.kind === "captions" ? <Captions size={12} /> : output.kind === "video" ? <FileVideo size={12} /> : <Folder size={12} />}{output.kind}</span>
            <strong>{output.relativePath.split(/[\\/]/).at(-1)}</strong>
          </div>
        )) : <p className="inspector-empty-text">还没有输出文件</p>}
      </div>
    </div>
  );
}

function HistoryPanel({ artifact }: { artifact: VisualArtifact }) {
  return (
    <div className="inspector-history">
      <div className="inspector-section">
        <div className="inspector-section-title">历史记录<small>{artifact.history.length + artifact.redoStack.length} 步</small></div>
        <ol className="artifact-history-list">
          {artifact.history.slice().reverse().map((entry, index) => (
            <li key={entry.id} className="artifact-history-item">
              <span className="history-revision">r{artifact.editRevision - index}</span>
              <span className="history-label">{entry.kind === "parameter" ? `参数修改 · ${entry.parameterId}` : entry.kind === "layer" ? `图层修改 · ${entry.layerId}` : entry.kind === "split-layer" ? `分割图层 · ${entry.layerId}` : entry.kind === "add-layer" ? `新增图层 · ${entry.layer.id}` : `删除图层 · ${entry.layerId}`}</span>
              <small>{new Date(entry.createdAt).toLocaleTimeString()}</small>
            </li>
          ))}
          {artifact.redoStack.map((entry) => (
            <li key={entry.id} className="artifact-history-item redo">
              <span className="history-label">{entry.kind === "parameter" ? `参数修改 · ${entry.parameterId}` : entry.kind === "layer" ? `图层修改 · ${entry.layerId}` : entry.kind === "split-layer" ? `分割图层 · ${entry.layerId}` : entry.kind === "add-layer" ? `新增图层 · ${entry.layer.id}` : `删除图层 · ${entry.layerId}`}（已撤销）</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function ParameterControl({ parameter, onCommit }: { parameter: EditableParameter; onCommit: (value: EditableParameterValue) => void }) {
  // 防御性检查：避免 parameter 为 undefined 时崩溃
  if (!parameter) return null;
  const [value, setValue] = useState<EditableParameterValue>(parameter.value);
  const latestValue = useRef<EditableParameterValue>(parameter.value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setValue(parameter.value); latestValue.current = parameter.value; }, [parameter.value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const setDraft = (next: EditableParameterValue) => { latestValue.current = next; setValue(next); };
  const scheduleTextCommit = (next: string) => { setDraft(next); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { timer.current = null; onCommit(next); }, 400); };
  const flushTextCommit = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; onCommit(latestValue.current); };
  return <div className="artifact-parameter-control"><label htmlFor={`parameter-${parameter.id}`}><span>{parameter.label}</span><small>{parameter.type}</small></label>{parameter.description ? <p>{parameter.description}</p> : null}{parameter.type === "text" ? <textarea id={`parameter-${parameter.id}`} maxLength={parameter.maxLength} onBlur={flushTextCommit} onChange={(event) => scheduleTextCommit(event.target.value)} value={String(value)} /> : parameter.type === "number" ? <div className="artifact-range"><input id={`parameter-${parameter.id}`} max={parameter.max} min={parameter.min} onChange={(event) => setDraft(Number(event.target.value))} onPointerUp={() => onCommit(latestValue.current)} step={parameter.step} type="range" value={Number(value)} /><output>{Number(value)}</output></div> : parameter.type === "boolean" ? <label className="artifact-switch"><input checked={Boolean(value)} id={`parameter-${parameter.id}`} onChange={(event) => { setDraft(event.target.checked); onCommit(event.target.checked); }} type="checkbox" /><span />{Boolean(value) ? "开启" : "关闭"}</label> : parameter.type === "select" ? <select id={`parameter-${parameter.id}`} onChange={(event) => { setDraft(event.target.value); onCommit(event.target.value); }} value={String(value)}>{parameter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : <div className="path-input"><Folder size={14} /><input id={`parameter-${parameter.id}`} onBlur={() => onCommit(value)} onChange={(event) => setDraft(event.target.value || null)} placeholder="选择项目内素材" value={typeof value === "string" ? value : ""} /></div>}</div>;
}
