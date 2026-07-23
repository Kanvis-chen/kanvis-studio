/** Timeline interaction model adapted from OpenCut Classic (MIT).
 * Upstream: https://github.com/OpenCut-app/opencut-classic
 * Copyright 2025-2026 OpenCut.
 *
 * Inline caption editing and drag state machine refined following the
 * architecture patterns documented by OpenChatCut (patterns only, no code).
 */
import type { Caption, EditableLayer, EditableLayerPatch, VisualArtifact } from "@visualhyper/core";
import { Minus, Plus, Scissors, Trash2, ZoomIn } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { useEditorStore } from "../store";

const BASE_PIXELS_PER_SECOND = 22;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 5;
const MIN_DURATION_FRAMES = 3;
const DRAG_THRESHOLD_PX = 4;

type DragMode = "move" | "trim-start" | "trim-end";
type Draft = { id: string; startFrame: number; durationFrames: number };
type CaptionDraft = { id: string; startMs: number; endMs: number };
type Interaction =
  | { kind: "layer"; mode: DragMode; layer: EditableLayer; originX: number; moved: boolean; pointerId: number; target: Element }
  | { kind: "caption"; mode: "trim-start" | "trim-end"; caption: Caption; originX: number; moved: boolean; pointerId: number; target: Element }
  | null;

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(rest < 10 ? 1 : 0).padStart(rest < 10 ? 4 : 2, "0")}`;
}

function snapFrame(frame: number, fps: number, disabled: boolean) {
  if (disabled) return Math.round(frame);
  const interval = Math.max(1, Math.round(fps / 2));
  return Math.round(frame / interval) * interval;
}

export function clipPreviewFrame(layer: Pick<EditableLayer, "startFrame" | "durationFrames">, fps: number) {
  const entranceOffset = Math.min(Math.max(0, layer.durationFrames - 1), Math.max(1, Math.round(fps * .5)));
  return layer.startFrame + entranceOffset;
}

export function timelineSeekFrame(pointerRatio: number, durationFrames: number) {
  return Math.round(Math.max(0, Math.min(1, pointerRatio)) * Math.max(0, durationFrames - 1));
}

export function captionStartFrame(caption: { startMs: number }, fps: number) {
  return Math.max(0, Math.round(caption.startMs * fps / 1_000));
}

export function canSplitCaptionAtMs(caption: Pick<Caption, "endMs" | "startMs">, timeMs: number) {
  return Number.isInteger(timeMs) && timeMs > caption.startMs && timeMs < caption.endMs;
}

export function canSplitLayerAtFrame(layer: Pick<EditableLayer, "allowedEdits" | "durationFrames" | "locked" | "startFrame">, frame: number) {
  return Number.isInteger(frame)
    && !layer.locked
    && layer.allowedEdits.includes("startFrame")
    && layer.allowedEdits.includes("durationFrames")
    && frame > layer.startFrame
    && frame < layer.startFrame + layer.durationFrames;
}

export function timelineShortcutAction(input: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
}, layer: Pick<EditableLayer, "allowedEdits" | "deleted" | "durationFrames" | "locked" | "startFrame">, currentFrame: number) {
  if (input.repeat || layer.deleted) return null;
  if ((input.ctrlKey || input.metaKey) && input.key.toLowerCase() === "b" && canSplitLayerAtFrame(layer, currentFrame)) return "split" as const;
  if ((input.key === "Delete" || input.key === "Backspace") && !layer.locked) return "delete" as const;
  if (input.key === "ArrowLeft") return "seek-left" as const;
  if (input.key === "ArrowRight") return "seek-right" as const;
  return null;
}

export function ArtifactTimeline({ artifact, selectedLayerId, currentFrame, onSelect, onSeek, onCommit, onSplit, onDelete }: {
  artifact: VisualArtifact;
  selectedLayerId: string;
  currentFrame: number;
  onSelect: (layerId: string) => void;
  onSeek: (frame: number) => void;
  onCommit: (layerId: string, patch: EditableLayerPatch) => void;
  onSplit: (layerId: string, splitFrame: number) => Promise<boolean>;
  onDelete: (layerId: string) => Promise<boolean>;
}) {
  const canvas = artifact.canvas;
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const [captionTimingDraft, setCaptionTimingDraft] = useState<CaptionDraft | null>(null);
  const captionTimingDraftRef = useRef<CaptionDraft | null>(null);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const interaction = useRef<Interaction>(null);
  const canEditTiming = (layer: EditableLayer) => !layer.locked && layer.allowedEdits.includes("startFrame") && layer.allowedEdits.includes("durationFrames");
  const fps = canvas?.fps ?? 30;
  const durationSeconds = canvas ? canvas.durationFrames / fps : 0;
  const width = Math.max(960, durationSeconds * BASE_PIXELS_PER_SECOND * zoom);
  const pxPerFrame = width / Math.max(1, canvas?.durationFrames ?? 1);
  const pxPerMs = pxPerFrame * fps / 1000;
  const tickSeconds = zoom < .65 ? 20 : zoom < 1.4 ? 10 : zoom < 2.8 ? 5 : 2;
  const visibleLayers = artifact.editableLayers.filter((layer) => !layer.deleted);
  const effectLayers = visibleLayers.filter((layer) => !["caption", "video", "audio", "image"].includes(layer.kind));
  const mediaLayers = visibleLayers.filter((layer) => layer.kind === "video" || layer.kind === "image");
  const audioLayers = visibleLayers.filter((layer) => layer.kind === "audio");

  const project = useEditorStore((store) => store.project);
  const commitProject = useEditorStore((store) => store.commit);
  const setPlayheadMs = useEditorStore((store) => store.setPlayhead);
  const setSelection = useEditorStore((store) => store.setSelection);
  const captions = project?.captions ?? [];
  const projectDurationMs = project?.settings.durationMs ?? Math.round((canvas?.durationFrames ?? 1) / fps * 1_000);

  useEffect(() => {
    if (selectedCaptionId && !captions.some((caption) => caption.id === selectedCaptionId)) setSelectedCaptionId(null);
  }, [captions, selectedCaptionId]);

  // Caption inline edit state. Rendered as a sibling textarea (not nested in button),
  // following the same pattern documented by OpenChatCut's CaptionPreviewEditor.
  const [editingCaptionId, setEditingCaptionId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState("");
  const [captionSaving, setCaptionSaving] = useState(false);
  const [captionSaveError, setCaptionSaveError] = useState("");
  const captionEditorRef = useRef<HTMLTextAreaElement>(null);

  const saveCaptionEdit = async (): Promise<boolean> => {
    if (!editingCaptionId || captionSaving) return false;
    const caption = captions.find((item) => item.id === editingCaptionId);
    if (!caption || caption.text === captionDraft) {
      setEditingCaptionId(null);
      setCaptionSaveError("");
      return true;
    }
    setCaptionSaving(true);
    setCaptionSaveError("");
    const saved = await commitProject([{ type: "caption.update", captionId: editingCaptionId, text: captionDraft }], "修改字幕");
    setCaptionSaving(false);
    if (!saved) {
      setCaptionSaveError("字幕保存失败，请保留当前文字并重试。");
      return false;
    }
    setEditingCaptionId(null);
    return true;
  };
  const startCaptionEdit = async (captionId: string, text: string) => {
    if (editingCaptionId && editingCaptionId !== captionId && !await saveCaptionEdit()) return;
    setEditingCaptionId(captionId);
    setCaptionDraft(text);
    setCaptionSaveError("");
  };
  const cancelCaptionEdit = () => { if (!captionSaving) { setEditingCaptionId(null); setCaptionSaveError(""); } };
  const onCaptionEditorKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void saveCaptionEdit(); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancelCaptionEdit(); }
  };

  useEffect(() => {
    if (!editingCaptionId) return;
    const editor = captionEditorRef.current;
    if (!editor) return;
    editor.focus();
    const end = editor.value.length;
    editor.setSelectionRange(end, end);
  }, [editingCaptionId]);

  // Exit caption edit when clicking outside the textarea (capture phase, like OpenChatCut).
  useEffect(() => {
    if (!editingCaptionId) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (!target.closest(".timeline-caption-editor") && !target.closest(".caption-clip")) {
        void saveCaptionEdit();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [editingCaptionId, captionDraft, captions]);

  const ticks = useMemo(() => Array.from({ length: Math.ceil(durationSeconds / tickSeconds) + 1 }, (_, index) => index * tickSeconds), [durationSeconds, tickSeconds]);

  useEffect(() => {
    function move(event: PointerEvent) {
      const active = interaction.current;
      if (!active || !canvas) return;
      const dx = event.clientX - active.originX;
      if (!active.moved && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      if (!active.moved) {
        active.moved = true;
        if (active.kind === "layer") onSelect(active.layer.id);
      }
      if (active.kind === "caption") {
        const frameMs = 1_000 / fps;
        const rawDeltaMs = dx / Math.max(pxPerMs, Number.EPSILON);
        const deltaMs = event.altKey ? Math.round(rawDeltaMs) : Math.round(Math.round(rawDeltaMs / frameMs) * frameMs);
        const minimumMs = Math.max(1, Math.round(frameMs));
        const { caption, mode } = active;
        const next = mode === "trim-start"
          ? { id: caption.id, startMs: Math.max(0, Math.min(caption.endMs - minimumMs, caption.startMs + deltaMs)), endMs: caption.endMs }
          : { id: caption.id, startMs: caption.startMs, endMs: Math.max(caption.startMs + minimumMs, Math.min(projectDurationMs, caption.endMs + deltaMs)) };
        captionTimingDraftRef.current = next;
        setCaptionTimingDraft(next);
      } else {
        const deltaFrames = snapFrame(dx / pxPerFrame, fps, event.altKey);
        const { layer, mode } = active;
        if (mode === "move") {
          const next = { id: layer.id, startFrame: Math.max(0, Math.min(canvas.durationFrames - layer.durationFrames, layer.startFrame + deltaFrames)), durationFrames: layer.durationFrames };
          draftRef.current = next; setDraft(next);
        } else if (mode === "trim-start") {
          const mediaMinimumStart = ["video", "audio"].includes(layer.kind) ? layer.startFrame - (layer.mediaStartFrame ?? 0) : 0;
          const nextStart = Math.max(0, mediaMinimumStart, Math.min(layer.startFrame + layer.durationFrames - MIN_DURATION_FRAMES, layer.startFrame + deltaFrames));
          const next = { id: layer.id, startFrame: nextStart, durationFrames: layer.durationFrames + layer.startFrame - nextStart };
          draftRef.current = next; setDraft(next);
        } else {
          const nextDuration = Math.max(MIN_DURATION_FRAMES, Math.min(canvas.durationFrames - layer.startFrame, layer.durationFrames + deltaFrames));
          const next = { id: layer.id, startFrame: layer.startFrame, durationFrames: nextDuration };
          draftRef.current = next; setDraft(next);
        }
      }
    }
    function end() {
      const active = interaction.current;
      if (!active) return;
      if (active.moved) {
        if (active.kind === "caption") {
          const latest = captionTimingDraftRef.current;
          if (latest) void commitProject([{ type: "caption.updateTiming", captionId: latest.id, startMs: latest.startMs, endMs: latest.endMs }], "裁剪字幕");
        } else {
          const latest = draftRef.current;
          if (latest) onCommit(latest.id, { startFrame: latest.startFrame, durationFrames: latest.durationFrames });
        }
      }
      try { active.target.releasePointerCapture(active.pointerId); } catch { /* already released */ }
      interaction.current = null;
      draftRef.current = null;
      setDraft(null);
      captionTimingDraftRef.current = null;
      setCaptionTimingDraft(null);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); };
  }, [canvas, commitProject, fps, onCommit, onSelect, projectDurationMs, pxPerFrame, pxPerMs]);

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (!canvas || document.activeElement?.matches("input,textarea,select,[contenteditable='true']")) return;
      const selectedCaption = captions.find((item) => item.id === selectedCaptionId);
      if (selectedCaption) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
          const splitMs = Math.round(currentFrame / fps * 1_000);
          if (canSplitCaptionAtMs(selectedCaption, splitMs)) {
            event.preventDefault();
            void splitCaption(selectedCaption, splitMs);
          }
          return;
        }
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const step = event.shiftKey ? Math.round(fps) : 1;
          const direction = event.key === "ArrowLeft" ? -1 : 1;
          onSeek(Math.max(0, Math.min(canvas.durationFrames - 1, currentFrame + direction * step)));
        }
        return;
      }
      if (!selectedLayerId) return;
      const layer = artifact.editableLayers.find((item) => item.id === selectedLayerId);
      if (!layer) return;
      const action = timelineShortcutAction(event, layer, currentFrame);
      if (action === "split") {
        event.preventDefault();
        void onSplit(layer.id, currentFrame);
        return;
      }
      if (action === "delete") {
        event.preventDefault();
        void onDelete(layer.id);
        return;
      }
      if (action === "seek-left" || action === "seek-right") {
        event.preventDefault();
        const step = event.shiftKey ? Math.round(fps) : 1;
        const direction = action === "seek-left" ? -1 : 1;
        onSeek(Math.max(0, Math.min(canvas.durationFrames - 1, currentFrame + direction * step)));
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [artifact.editableLayers, canvas, captions, currentFrame, fps, onDelete, onSeek, onSplit, selectedCaptionId, selectedLayerId]);

  if (!canvas) return null;
  const selectedCaption = captions.find((caption) => caption.id === selectedCaptionId);
  const selectedLayer = selectedCaption ? undefined : visibleLayers.find((layer) => layer.id === selectedLayerId);
  const editingCaption = captions.find((caption) => caption.id === editingCaptionId);
  const splitTimeMs = Math.round(currentFrame / fps * 1_000);
  const canSplitSelected = selectedCaption
    ? canSplitCaptionAtMs(selectedCaption, splitTimeMs)
    : Boolean(selectedLayer && canSplitLayerAtFrame(selectedLayer, currentFrame));
  function seek(event: ReactPointerEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const frame = timelineSeekFrame((event.clientX - rect.left) / rect.width, canvas!.durationFrames);
    onSeek(frame);
  }
  function startDrag(event: ReactPointerEvent, layer: EditableLayer, mode: DragMode) {
    if (!canEditTiming(layer)) return;
    event.stopPropagation();
    // Do not preventDefault — setPointerCapture + touchAction:'none' on the clip handles the rest.
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    setSelectedCaptionId(null);
    onSelect(layer.id);
    draftRef.current = null;
    interaction.current = { kind: "layer", mode, layer, originX: event.clientX, moved: false, pointerId: event.pointerId, target: event.currentTarget as Element };
  }

  function startCaptionDrag(event: ReactPointerEvent, caption: Caption, mode: "trim-start" | "trim-end") {
    event.preventDefault();
    event.stopPropagation();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    setSelectedCaptionId(caption.id);
    setSelection(caption.sceneId);
    captionTimingDraftRef.current = null;
    interaction.current = { kind: "caption", mode, caption, originX: event.clientX, moved: false, pointerId: event.pointerId, target: event.currentTarget as Element };
  }

  async function splitCaption(caption: Caption, atMs: number): Promise<boolean> {
    if (!canSplitCaptionAtMs(caption, atMs)) return false;
    const rightCaptionId = `caption-split-${crypto.randomUUID()}`;
    const saved = await commitProject([{ type: "caption.split", captionId: caption.id, rightCaptionId, splitMs: atMs }], "分割字幕");
    if (saved) setSelectedCaptionId(rightCaptionId);
    return saved;
  }

  function renderClip(layer: EditableLayer) {
    const value = draft?.id === layer.id ? draft : layer;
    const isSelected = layer.id === selectedLayerId;
    const canEdit = canEditTiming(layer);
    const left = value.startFrame * pxPerFrame;
    const clipWidth = Math.max(12, value.durationFrames * pxPerFrame);
    return (
      <div
        className={`artifact-track-clip ${isSelected ? "active" : ""} ${layer.locked ? "locked" : ""}`}
        key={layer.id}
        onClick={() => { setSelectedCaptionId(null); onSelect(layer.id); onSeek(clipPreviewFrame(layer, fps)); }}
        onPointerDown={(event) => startDrag(event, layer, "move")}
        role="button"
        tabIndex={0}
        style={{ left, width: clipWidth, touchAction: "none", userSelect: "none" }}
        title={`${layer.name ?? layer.id} · ${formatTime(value.startFrame / fps)}`}
      >
        {canEdit ? <div className="timeline-trim-handle start" onPointerDown={(event) => startDrag(event, layer, "trim-start")} role="button" aria-label="裁切起点" /> : null}
        <span className="clip-label">{layer.name ?? layer.text ?? layer.id}</span>
        <small>{(value.durationFrames / fps).toFixed(1)}s</small>
        {canEdit ? <div className="timeline-trim-handle end" onPointerDown={(event) => startDrag(event, layer, "trim-end")} role="button" aria-label="裁切终点" /> : null}
      </div>
    );
  }

  function renderCaptionClips() {
    return captions.map((caption) => {
      const value = captionTimingDraft?.id === caption.id ? captionTimingDraft : caption;
      const isEditing = editingCaptionId === caption.id;
      const isSelected = selectedCaptionId === caption.id;
      const captionLeft = value.startMs * pxPerMs;
      const captionWidth = Math.max(20, (value.endMs - value.startMs) * pxPerMs);
      return (
        <div
          className={`artifact-track-clip caption-clip ${isEditing ? "is-editing" : ""} ${isSelected ? "active" : ""}`}
          key={caption.id}
          onClick={() => {
            setSelectedCaptionId(caption.id);
            setSelection(caption.sceneId);
            setPlayheadMs(caption.startMs);
            onSeek(captionStartFrame(caption, fps));
          }}
          onDoubleClick={(event) => { event.preventDefault(); event.stopPropagation(); void startCaptionEdit(caption.id, caption.text); }}
          role="button"
          tabIndex={0}
          style={{ left: captionLeft, width: captionWidth, touchAction: "none", userSelect: isEditing ? "auto" : "none" }}
          title={`${caption.text} · ${formatTime(value.startMs / 1000)} – ${formatTime(value.endMs / 1000)}`}
        >
          <div className="timeline-trim-handle start" onPointerDown={(event) => startCaptionDrag(event, caption, "trim-start")} role="button" aria-label="裁切字幕起点" />
          <span className="caption-text">{caption.text}</span>
          <div className="timeline-trim-handle end" onPointerDown={(event) => startCaptionDrag(event, caption, "trim-end")} role="button" aria-label="裁切字幕终点" />
        </div>
      );
    });
  }

  return <section className={`artifact-layer-timeline panel-surface ${expanded ? "is-expanded" : "is-compact"}`}>
    <header><div><strong>画面轨道</strong><span>{expanded ? `${visibleLayers.length} 个专业图层 · ${captions.length} 段逐句字幕` : `${effectLayers.length} 个特效 · ${captions.length} 段字幕`} · {formatTime(durationSeconds)}</span></div>
      <div className="timeline-toolbar"><span className="timeline-time-readout">{formatTime(currentFrame / fps)}</span>
        <button aria-label="在播放头处分割选中片段" className="timeline-split-button" disabled={!canSplitSelected} onClick={() => { if (selectedCaption) void splitCaption(selectedCaption, splitTimeMs); else if (selectedLayer) void onSplit(selectedLayer.id, currentFrame); }} title={canSplitSelected ? `${selectedCaption ? "分割字幕" : "分割片段"}（Ctrl+B）` : "把播放头放到选中片段内部"} type="button"><Scissors size={12} />分割</button>
        <button aria-label="删除选中片段" className="timeline-delete-button" disabled={Boolean(selectedCaption) || !selectedLayer || selectedLayer.locked} onClick={() => { if (selectedLayer) void onDelete(selectedLayer.id); }} title={selectedCaption ? "逐句字幕暂不支持整段删除" : selectedLayer?.locked ? "锁定片段不能删除" : "删除片段（Delete）"} type="button"><Trash2 size={12} /></button>
        <button aria-label="缩小时间轴" onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value / 1.35))} type="button"><Minus size={12} /></button>
        <button aria-label="适配整个时间轴" onClick={() => { setZoom(MIN_ZOOM); scrollRef.current?.scrollTo({ left: 0 }); }} type="button"><ZoomIn size={12} /></button>
        <button aria-label="放大时间轴" onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value * 1.35))} type="button"><Plus size={12} /></button>
        <button className="timeline-density-toggle" onClick={() => setExpanded((value) => !value)} type="button">{expanded ? "收起图层" : "展开专业轨道"}</button>
      </div></header>
    {editingCaption ? <div className="timeline-caption-editor" role="group" aria-label="字幕编辑器">
      <div className="timeline-caption-editor-heading"><span><strong>编辑字幕</strong><small>{formatTime(editingCaption.startMs / 1_000)} – {formatTime(editingCaption.endMs / 1_000)}</small></span><em>输入内容会实时显示在预览画面</em></div>
      <textarea
        aria-label={`编辑字幕：${editingCaption.text}`}
        disabled={captionSaving}
        onChange={(event) => setCaptionDraft(event.target.value)}
        onKeyDown={onCaptionEditorKeyDown}
        ref={captionEditorRef}
        rows={2}
        value={captionDraft}
      />
      <div className="timeline-caption-editor-actions"><span>{captionSaveError || "Enter 完成 · Shift+Enter 换行 · 点击空白处自动保存 · Esc 取消"}</span><button disabled={captionSaving} onClick={cancelCaptionEdit} type="button">取消</button><button className="primary" disabled={captionSaving} onClick={() => void saveCaptionEdit()} type="button">{captionSaving ? "保存中…" : "完成"}</button></div>
    </div> : null}
    <div className="artifact-layer-timeline-body">
      {expanded ? <div className="artifact-track-labels"><div className="timeline-ruler-spacer" /><button className={selectedCaption ? "active" : ""} onClick={() => { const first = captions[0]; if (first) { setSelectedCaptionId(first.id); onSeek(captionStartFrame(first, fps)); } }} type="button">逐句字幕</button>{visibleLayers.map((layer) => <button className={!selectedCaption && layer.id === selectedLayerId ? "active" : ""} key={layer.id} onClick={() => { setSelectedCaptionId(null); onSelect(layer.id); }} type="button">{layer.name ?? layer.id}</button>)}</div> : <div className="artifact-track-labels artifact-track-labels-compact"><div className="timeline-ruler-spacer" /><span>特效</span><span>字幕</span><span>视频素材</span><span>声音</span></div>}
      <div className="artifact-track-scroll" ref={scrollRef}>
        <div className={`artifact-track-content ${expanded ? "" : "artifact-track-content-compact"}`} style={{ width }}>
          <div className="timeline-ruler" onPointerDown={seek}>{ticks.map((time) => <span key={time} style={{ left: time * fps * pxPerFrame }}><i />{formatTime(time)}</span>)}</div>
          <div className="timeline-playhead" style={{ left: currentFrame * pxPerFrame }}><i /></div>
          {expanded ? <><div className="artifact-track-row caption-lane">{renderCaptionClips()}</div>{visibleLayers.map((layer) => <div className="artifact-track-row" key={layer.id}>{renderClip(layer)}</div>)}</> : <>
            <div className="artifact-track-row artifact-track-row-compact effect-lane">{effectLayers.map(renderClip)}</div>
            <div className="artifact-track-row artifact-track-row-compact caption-lane">{renderCaptionClips()}</div>
            <div className="artifact-track-row artifact-track-row-compact media-lane">{mediaLayers.map(renderClip)}</div>
            <div className="artifact-track-row artifact-track-row-compact audio-lane">{audioLayers.map(renderClip)}</div>
          </>}
        </div>
      </div>
    </div>
    <footer className="timeline-help">拖动片段两端裁剪 · 双击字幕编辑文字 · Ctrl+B 分割字幕/视频 · Alt 拖动关闭吸附 · ←/→ 逐帧预览</footer>
  </section>;
}
