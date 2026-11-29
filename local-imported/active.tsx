import React from "react";
import {
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Kanvis Motion Overlay — 可在 MotionComponentStudio 编辑的动效包
// 自包含组件（只依赖 react + remotion）。所有视觉内容限制在自身 bounds 内，
// 默认透明无边框；backgroundOpacity 调高时显示卡片底色 / 阴影 / 模糊。
// 设计画布 = 540x960（竖屏）。坐标、字号按手机全屏观看距离设计。

export const FPS = 25;
export const DURATION_IN_FRAMES = 8554;

const FONT =
  'Inter, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

type Common = { backgroundOpacity?: number; accentColor?: string };

// ───────────────────────── 1. TitleReveal 标题定格 ─────────────────────────
type TitleProps = Common & { title?: string; subtitle?: string };
export const TitleReveal: React.FC<TitleProps> = ({
  title = "用 AI 把专业变成生意",
  subtitle = "一门自己说了算的生意",
  accentColor = "#F2A900",
  backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 90 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 500, height: 300,
        boxSizing: "border-box", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "26px 30px", borderRadius: 28, textAlign: "center",
        background: `rgba(8,12,20,${0.5 * alpha})`,
        border: alpha > 0 ? `1px solid ${accentColor}66` : "none",
        boxShadow: alpha > 0 ? `0 26px 80px rgba(0,0,0,${0.4 * alpha})` : "none",
        opacity: enter,
        transform: `translateY(${(1 - enter) * 30}px) scale(${0.95 + enter * 0.05})`,
        fontFamily: FONT,
      }}
    >
      <div style={{ width: 66, height: 6, borderRadius: 6, background: accentColor, marginBottom: 18 }} />
      <div style={{ fontSize: 50, fontWeight: 800, color: "#fff", lineHeight: 1.2, letterSpacing: "0.02em", textShadow: "0 4px 18px rgba(0,0,0,0.55)" }}>{title}</div>
      <div style={{ marginTop: 14, fontSize: 25, color: "rgba(255,255,255,0.82)", lineHeight: 1.5, textShadow: "0 2px 10px rgba(0,0,0,0.55)" }}>{subtitle}</div>
    </div>
  );
};

// ───────────────────────── 2. MetricFocus 数字聚焦 ─────────────────────────
type MetricProps = Common & { title?: string; value?: string; unit?: string; subtitle?: string };
export const MetricFocus: React.FC<MetricProps> = ({
  title = "关键指标", value = "87%", unit = "", subtitle = "一句话说明",
  accentColor = "#38BDF8", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  const p = interpolate(frame, [0, 26], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 380, height: 380,
        boxSizing: "border-box", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: 28, borderRadius: 30,
        background: `rgba(7,14,24,${0.5 * alpha})`,
        border: alpha > 0 ? `1px solid ${accentColor}55` : "none",
        boxShadow: alpha > 0 ? `0 26px 80px rgba(0,0,0,${0.42 * alpha})` : "none",
        opacity: enter, transform: `scale(${0.9 + enter * 0.1})`, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "0.14em", color: "rgba(255,255,255,0.7)" }}>{title}</div>
      <svg viewBox="0 0 200 120" style={{ width: 200, height: 120, margin: "8px 0" }}>
        <path d="M 20 110 A 90 90 0 0 1 180 110" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="14" strokeLinecap="round" pathLength="100" />
        <path d="M 20 110 A 90 90 0 0 1 180 110" fill="none" stroke={accentColor} strokeWidth="14" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - p * 100} pathLength="100" />
      </svg>
      <div style={{ display: "flex", alignItems: "baseline" }}>
        <b style={{ fontSize: 64, color: "#fff", textShadow: `0 0 26px ${accentColor}88` }}>{value}</b>
        {unit ? <span style={{ marginLeft: 8, fontSize: 18, color: accentColor, fontWeight: 800 }}>{unit}</span> : null}
      </div>
      <div style={{ marginTop: 8, fontSize: 20, color: "rgba(255,255,255,0.78)", textAlign: "center" }}>{subtitle}</div>
    </div>
  );
};

// ───────────────────────── 3. StepFlow 步骤流 ─────────────────────────
type StepProps = Common & { title?: string; item1?: string; item2?: string; item3?: string };
export const StepFlow: React.FC<StepProps> = ({
  title = "三步做成", item1 = "写动效层", item2 = "渲透明轨道", item3 = "叠进成片",
  accentColor = "#34D399", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  const steps = [item1, item2, item3];
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 500, height: 330,
        boxSizing: "border-box", padding: 24, borderRadius: 28,
        background: `rgba(8,14,22,${0.5 * alpha})`,
        border: alpha > 0 ? `1px solid ${accentColor}55` : "none",
        boxShadow: alpha > 0 ? `0 24px 70px rgba(0,0,0,${0.4 * alpha})` : "none",
        fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 24, fontWeight: 800, color: "#fff", marginBottom: 16 }}>{title}</div>
      {steps.map((s, i) => {
        const t = 6 + i * 9;
        const e = spring({ frame: frame - t, fps, config: { damping: 14, stiffness: 120 }, durationInFrames: 18 });
        const vis = frame >= t ? e : 0;
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", marginBottom: 14, opacity: vis, transform: `translateX(${(1 - vis) * 24}px)` }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: accentColor, color: "#04121a", fontWeight: 900, fontSize: 22, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{i + 1}</div>
            <div style={{ marginLeft: 14, fontSize: 26, fontWeight: 700, color: "#fff" }}>{s}</div>
            {i < steps.length - 1 ? <div style={{ flex: 1, height: 2, marginLeft: 12, background: "rgba(255,255,255,0.16)" }} /> : null}
          </div>
        );
      })}
    </div>
  );
};

// ───────────────────────── 4. CompareSplit 对比 ─────────────────────────
type CompareProps = Common & { title?: string; item1?: string; item2?: string; value?: string };
export const CompareSplit: React.FC<CompareProps> = ({
  title = "两种做法", item1 = "传统流程", item2 = "AI 工作流", value = "VS",
  accentColor = "#A78BFA", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 15, stiffness: 100 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  const col = (text: string, c: string, side: number, delay: number) => {
    const vis = frame >= delay ? spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 120 } }) : 0;
    return (
      <div style={{ flex: 1, padding: "16px 14px", borderRadius: 18, background: `rgba(10,16,26,${0.55 * alpha})`, border: `1px solid ${c}55`, opacity: vis, transform: `translateY(${(1 - vis) * 20}px)` }}>
        <div style={{ fontSize: 23, color: "#fff", lineHeight: 1.45, fontWeight: 700 }}>{text}</div>
      </div>
    );
  };
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 500, height: 300,
        boxSizing: "border-box", padding: 22, borderRadius: 28,
        background: `rgba(8,12,20,${0.5 * alpha})`,
        border: alpha > 0 ? `1px solid ${accentColor}55` : "none",
        boxShadow: alpha > 0 ? `0 24px 70px rgba(0,0,0,${0.4 * alpha})` : "none",
        opacity: enter, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 23, fontWeight: 800, color: "#fff", textAlign: "center", marginBottom: 10 }}>{title}</div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
        {col(item1, "#94A3B8", 0, 4)}
        <div style={{ fontSize: 30, fontWeight: 900, color: accentColor }}>{value}</div>
        {col(item2, accentColor, 1, 12)}
      </div>
    </div>
  );
};

// ───────────────────────── 5. QuoteLockup 金句卡 ─────────────────────────
type QuoteProps = Common & { title?: string; subtitle?: string };
export const QuoteLockup: React.FC<QuoteProps> = ({
  title = "动效不是装饰，是让数据自己说话。", subtitle = "KANVIS",
  accentColor = "#F2A900", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 105 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 500, height: 210,
        boxSizing: "border-box", padding: "28px 32px", borderRadius: 24,
        background: `linear-gradient(120deg,rgba(8,20,15,${0.82 * alpha}),rgba(10,14,24,${0.7 * alpha}))`,
        borderLeft: `5px solid ${accentColor}`,
        boxShadow: alpha > 0 ? `0 24px 70px rgba(0,0,0,${0.38 * alpha})` : "none",
        opacity: enter, transform: `translateX(${(1 - enter) * -36}px)`, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 36, fontWeight: 720, color: "#fff", lineHeight: 1.35 }}>{title}</div>
      <div style={{ marginTop: 14, color: accentColor, fontSize: 17, fontWeight: 800, letterSpacing: "0.18em" }}>{subtitle}</div>
    </div>
  );
};

// ───────────────────────── 6. KeywordBurst 关键词炸裂 ─────────────────────────
type KwProps = Common & { keyword?: string; caption?: string };
export const KeywordBurst: React.FC<KwProps> = ({
  keyword = "重点词", caption = "一句话解释", accentColor = "#FB7185", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 9, stiffness: 140 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 500, height: 170,
        boxSizing: "border-box", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", padding: 20,
        background: alpha > 0 ? `rgba(8,12,20,${0.5 * alpha})` : "none",
        borderRadius: 24, opacity: pop, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 46, fontWeight: 900, color: "#fff", textShadow: `0 0 24px ${accentColor}aa`, transform: `scale(${0.7 + pop * 0.3})` }}>{keyword}</div>
      <div style={{ marginTop: 10, fontSize: 24, color: "rgba(255,255,255,0.85)", textAlign: "center" }}>{caption}</div>
    </div>
  );
};

// ───────────────────────── 7. ChapterMarker 章节标记 ─────────────────────────
type ChapProps = Common & { label?: string; index?: string };
export const ChapterMarker: React.FC<ChapProps> = ({
  label = "第一章", index = "01", accentColor = "#38BDF8", backgroundOpacity = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 13, stiffness: 120 } });
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 320, height: 72,
        boxSizing: "border-box", display: "flex", alignItems: "center", gap: 12,
        padding: "0 18px", borderRadius: 16,
        background: `rgba(6,10,18,${0.5 * Math.max(0, Math.min(1, backgroundOpacity))})`,
        border: `1px solid ${accentColor}55`, opacity: enter,
        transform: `translateX(${(1 - enter) * -24}px)`, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 26, fontWeight: 900, color: accentColor }}>{index}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: "#fff" }}>{label}</div>
    </div>
  );
};

// ───────────────────────── 8. CaptionHighlight 字幕条 ─────────────────────────
type CapProps = Common & { title?: string };
export const CaptionHighlight: React.FC<CapProps> = ({
  title = "字幕内容", accentColor = "#FFFFFF", backgroundOpacity = 0.62,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 160 } });
  const alpha = Math.max(0, Math.min(1, backgroundOpacity));
  return (
    <div
      style={{
        position: "absolute", left: 0, top: 0, width: 520, height: 120,
        boxSizing: "border-box", display: "flex", alignItems: "center",
        justifyContent: "center", padding: "12px 22px", borderRadius: 18,
        background: `rgba(4,8,14,${alpha})`,
        opacity: enter, transform: `translateY(${(1 - enter) * 16}px)`, fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 600, color: "#fff", lineHeight: 1.4, textAlign: "center", textShadow: "0 2px 8px rgba(0,0,0,0.7)" }}>{title}</div>
    </div>
  );
};

// ───────────────────────── 清单（MOTION_COMPONENTS） ─────────────────────────
export const MOTION_COMPONENTS = [
  {
    id: "TitleReveal", name: "标题定格", description: "开场标题 + 副标题", category: "text", glyph: "T",
    component: TitleReveal, durationInFrames: 110,
    bounds: { x: 0, y: 0, width: 500, height: 300 },
    defaultPosition: { x: 20, y: 560, scale: 1 },
    defaultProps: { title: "用 AI 把专业变成生意", subtitle: "一门自己说了算的生意", accentColor: "#F2A900" },
    propsSchema: {
      title: { type: "text", label: "主标题" },
      subtitle: { type: "text", label: "副标题" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "MetricFocus", name: "数字聚焦", description: "环形进度 + 大数字", category: "metric", glyph: "87",
    component: MetricFocus, durationInFrames: 110,
    bounds: { x: 0, y: 0, width: 380, height: 380 },
    defaultPosition: { x: 80, y: 490, scale: 1 },
    defaultProps: { title: "关键指标", value: "87%", unit: "", subtitle: "一句话说明", accentColor: "#38BDF8" },
    propsSchema: {
      title: { type: "text", label: "标签" },
      value: { type: "text", label: "数值" },
      unit: { type: "text", label: "单位" },
      subtitle: { type: "text", label: "说明" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "StepFlow", name: "步骤流", description: "三步横向流程", category: "structure", glyph: "123",
    component: StepFlow, durationInFrames: 130,
    bounds: { x: 0, y: 0, width: 500, height: 330 },
    defaultPosition: { x: 20, y: 520, scale: 1 },
    defaultProps: { title: "三步做成", item1: "写动效层", item2: "渲透明轨道", item3: "叠进成片", accentColor: "#34D399" },
    propsSchema: {
      title: { type: "text", label: "标题" },
      item1: { type: "text", label: "步骤1" },
      item2: { type: "text", label: "步骤2" },
      item3: { type: "text", label: "步骤3" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "CompareSplit", name: "对比分屏", description: "左右两栏对比", category: "chart", glyph: "VS",
    component: CompareSplit, durationInFrames: 120,
    bounds: { x: 0, y: 0, width: 500, height: 300 },
    defaultPosition: { x: 20, y: 560, scale: 1 },
    defaultProps: { title: "两种做法", item1: "传统流程", item2: "AI 工作流", value: "VS", accentColor: "#A78BFA" },
    propsSchema: {
      title: { type: "text", label: "标题" },
      item1: { type: "text", label: "左侧内容" },
      item2: { type: "text", label: "右侧内容" },
      value: { type: "text", label: "中间标记" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "QuoteLockup", name: "金句卡", description: "结论句 + 署名", category: "text", glyph: "“ ”",
    component: QuoteLockup, durationInFrames: 110,
    bounds: { x: 0, y: 0, width: 500, height: 210 },
    defaultPosition: { x: 20, y: 600, scale: 1 },
    defaultProps: { title: "动效不是装饰，是让数据自己说话。", subtitle: "KANVIS", accentColor: "#F2A900" },
    propsSchema: {
      title: { type: "text", label: "金句" },
      subtitle: { type: "text", label: "来源" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "KeywordBurst", name: "关键词炸裂", description: "关键词弹出 + 注释", category: "text", glyph: "K",
    component: KeywordBurst, durationInFrames: 90,
    bounds: { x: 0, y: 0, width: 500, height: 170 },
    defaultPosition: { x: 20, y: 640, scale: 1 },
    defaultProps: { keyword: "重点词", caption: "一句话解释", accentColor: "#FB7185" },
    propsSchema: {
      keyword: { type: "text", label: "关键词" },
      caption: { type: "text", label: "注释" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "ChapterMarker", name: "章节标记", description: "序号 + 章节名", category: "text", glyph: "01",
    component: ChapterMarker, durationInFrames: 90,
    bounds: { x: 0, y: 0, width: 320, height: 72 },
    defaultPosition: { x: 20, y: 24, scale: 1 },
    defaultProps: { label: "第一章", index: "01", accentColor: "#38BDF8" },
    propsSchema: {
      label: { type: "text", label: "章节名" },
      index: { type: "text", label: "序号" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
  {
    id: "CaptionHighlight", name: "字幕条", description: "底部字幕（可编辑文字）", category: "text", glyph: "字",
    component: CaptionHighlight, durationInFrames: 90,
    bounds: { x: 0, y: 0, width: 520, height: 120 },
    defaultPosition: { x: 10, y: 840, scale: 1 },
    defaultProps: { title: "字幕内容", accentColor: "#FFFFFF" },
    propsSchema: {
      title: { type: "text", label: "字幕" },
      accentColor: { type: "color", label: "强调色" },
    },
  },
];

// ═══════════════ MOTION_TIMELINE（实例轨道）— 由脚本填充 ═══════════════
export const MOTION_TIMELINE = [
  {
    "componentId": "TitleReveal",
    "startFrame": 0,
    "durationInFrames": 100,
    "position": {
      "x": 20,
      "y": 560,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "给 WorkBuddy 装上这 7 个关键插件",
      "subtitle": "让它真正进入你的工作流",
      "accentColor": "#F2A900"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 700,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "Humanizer ZH",
      "index": "01",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "QuoteLockup",
    "startFrame": 1350,
    "durationInFrames": 112,
    "position": {
      "x": 20,
      "y": 600,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "把机器枪往回拉",
      "subtitle": "让 AI 文字更像人在聊天",
      "accentColor": "#F2A900"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 1850,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "Web Access",
      "index": "02",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 2115,
    "durationInFrames": 94,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "普通AI能告诉你网页里可能有什么,但是Web Access,",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CompareSplit",
    "startFrame": 2250,
    "durationInFrames": 125,
    "position": {
      "x": 20,
      "y": 560,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "信息整理",
      "item1": "自己打开几十个页面",
      "item2": "让它进浏览器整理",
      "value": "VS",
      "accentColor": "#A78BFA"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 2572,
    "durationInFrames": 357,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "注意,我说的是正常的信息整理和工作辅助,别拿去做平台禁止的自动化操作,它真正省掉的不是几次点击,而是那种打开网页找信息复制,切回来粘贴再整理,这种特别碎的工作。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 2944,
    "durationInFrames": 19,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "你一天背着网页,",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 3150,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "SmartCharts",
      "index": "03",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "MetricFocus",
    "startFrame": 3700,
    "durationInFrames": 125,
    "position": {
      "x": 80,
      "y": 490,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "效率公式",
      "value": "3 → 1",
      "unit": "",
      "subtitle": "看数据 / 图表 / 展示 压成一步",
      "accentColor": "#34D399"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 4000,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "FrontEnd Dev",
      "index": "04",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 4525,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "Skill Scanner",
      "index": "05",
      "accentColor": "#FB7185"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 5200,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "Self Improvement",
      "index": "06",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "QuoteLockup",
    "startFrame": 5675,
    "durationInFrames": 112,
    "position": {
      "x": 20,
      "y": 600,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "不是让 AI 多记东西，而是让你少重复说废话",
      "subtitle": "Self Improvement",
      "accentColor": "#F2A900"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 6132,
    "durationInFrames": 233,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "Self Improvement做的就是把一部分有效反馈慢慢沉淀下来,你可以把它理解成不是让AI多记东西,而是让你少重复说废话。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "ChapterMarker",
    "startFrame": 6425,
    "durationInFrames": 88,
    "position": {
      "x": 20,
      "y": 24,
      "scale": 1
    },
    "backgroundOpacity": 0.45,
    "props": {
      "label": "AI Hot",
      "index": "07",
      "accentColor": "#38BDF8"
    }
  },
  {
    "componentId": "QuoteLockup",
    "startFrame": 7175,
    "durationInFrames": 112,
    "position": {
      "x": 20,
      "y": 600,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "不是让我看更多，而是先替我过滤掉不重要的",
      "subtitle": "AI Hot",
      "accentColor": "#F2A900"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 7474,
    "durationInFrames": 77,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "写东西太像AI,就用Humanizer ZH。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 7552,
    "durationInFrames": 123,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "经常查网页资料,就试试Web Access,天天处理数据,就上Smart Charts。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 7686,
    "durationInFrames": 56,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "想快速做页面,就用FrontEnd Dev。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CompareSplit",
    "startFrame": 7750,
    "durationInFrames": 125,
    "position": {
      "x": 20,
      "y": 560,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "工作方式变了",
      "item1": "以前你在问 AI 问题",
      "item2": "现在你在把活交给 AI",
      "value": "→",
      "accentColor": "#A78BFA"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 7909,
    "durationInFrames": 66,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "每天信息太多,就试试Self Improvement。 如果看不过来,就用AI Hot。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 7984,
    "durationInFrames": 168,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "当你开始让Skill真正进入自己的工作流,你会发现WorkBody和普通聊天机器人最大的区别就出来了。",
      "accentColor": "#FFFFFF"
    }
  },
  {
    "componentId": "MetricFocus",
    "startFrame": 8250,
    "durationInFrames": 100,
    "position": {
      "x": 80,
      "y": 490,
      "scale": 1
    },
    "backgroundOpacity": 0.5,
    "props": {
      "title": "7 个 Skill 清单",
      "value": "评论区",
      "unit": "",
      "subtitle": "打「名不帮工具包」领取",
      "accentColor": "#34D399"
    }
  },
  {
    "componentId": "CaptionHighlight",
    "startFrame": 8386,
    "durationInFrames": 162,
    "position": {
      "x": 10,
      "y": 840,
      "scale": 1
    },
    "backgroundOpacity": 0.62,
    "props": {
      "text": "想要的话,评论区打名不帮工具包。 我把完整版整理给你。 关注我,学习更多AI知识。",
      "accentColor": "#FFFFFF"
    }
  }
];

export default TitleReveal;
