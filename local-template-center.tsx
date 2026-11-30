import React, { useEffect, useMemo, useState } from "react";

export type CloudTemplateItem = {
  id: string;
  title: string;
  category: string;
  orientation: "横版" | "竖版";
  tier: "free" | "pro";
  badge: string;
  desc: string;
  cover: string;
  video: string;
  presetComponents: string[];
  componentLabels?: string[];
  presetProps?: Record<string, Record<string, unknown>>;
};

const FALLBACK_TEMPLATES: CloudTemplateItem[] = [
  {
    id: "tpl-flagship-liquid-glass",
    title: "液态玻璃质感指标模板（旗舰体验）",
    category: "视觉创意",
    orientation: "横版",
    tier: "free",
    badge: "免费体验",
    desc: "高饱和透底磨砂 + 镜面高边 + 斜向扫掠高光（Sweep Glint），免费体验商业级视觉质感。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/flagship_liquid_glass.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/flagship_liquid_glass.mp4",
    presetComponents: ["LiquidGlass", "FlipCounter", "RadialTicks"],
    componentLabels: ["液态玻璃卡", "机械翻牌数字", "HUD 刻度环"],
    presetProps: {
      LiquidGlass: { title: "LIQUID GLASS", value: "98.4%", subtitle: "镜面高光 · 折射质感", accentColor: "#2fd6a3" },
    },
  },
  {
    id: "tpl-talk-hud",
    title: "口播数据与 HUD 仪表模板",
    category: "口播",
    orientation: "横版",
    tier: "free",
    badge: "免费体验",
    desc: "专为数字人/真人口播设计：HUD 刻度环 + 翻牌数字 + 左右对比卡，避开人脸左右两侧排布。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_timeline.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_001_kanvis_studio.mp4",
    presetComponents: ["CompareSplit", "FlipCounter", "RadialTicks"],
    componentLabels: ["左右对比卡", "机械翻牌数字", "HUD 刻度环"],
    presetProps: {
      CompareSplit: { title: "口播效率对比", item1: "手动剪辑 3 小时", item2: "AI 工作流 10 分钟", value: "18×", accentColor: "#38bdf8" },
      FlipCounter: { title: "单期节省时间", value: "170", subtitle: "分钟 / 每条视频", accentColor: "#2fd6a3" },
      RadialTicks: { title: "完播率提升", value: "89%", subtitle: "RETENTION", accentColor: "#38bdf8" },
    },
  },
  {
    id: "tpl-promo-v3",
    title: "软件发布与产品亮点模板",
    category: "产品宣传",
    orientation: "横版",
    tier: "free",
    badge: "免费体验",
    desc: "适合 AI 工具演示与功能发布拆解：核心数字卡 + 折线增长趋势 + 2×2 指标矩阵。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_promo.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["MetricFocus", "LineTrend", "StatGrid"],
    componentLabels: ["核心数字聚焦", "折线增长趋势", "2×2 指标矩阵"],
    presetProps: {
      MetricFocus: { title: "全新 V3 引擎", value: "9.6×", subtitle: "本地极速渲染导出", accentColor: "#a78bfa" },
      LineTrend: { title: "账号涨粉趋势", value: "+240%", subtitle: "LAST 30 DAYS", accentColor: "#a78bfa" },
      StatGrid: { title: "核心亮点", value: "69 种动效", item1: "SRT 自动铺卡", item2: "透明 MOV 导出", item3: "自定义代码" },
    },
  },
  {
    id: "tpl-data-matrix",
    title: "多维指标与柱状对比模板",
    category: "知识讲解",
    orientation: "横版",
    tier: "free",
    badge: "免费体验",
    desc: "干货拆解与课程讲解专用：动态柱状图 + 环形进度 + 涨跌标签，一键铺入时间轴。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_matrix.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["BarChart", "ProgressRing", "DeltaBadge"],
    componentLabels: ["动态柱状图", "环形进度条", "涨跌标签卡"],
    presetProps: {
      BarChart: { title: "内容数据对比", item1: "完播率", item2: "互动率", item3: "转化率", accentColor: "#f59e0b" },
      ProgressRing: { title: "课程完成度", value: "92%", subtitle: "PHASE 03", accentColor: "#f59e0b" },
      DeltaBadge: { title: "本周新增粉丝", value: "+3,420", subtitle: "环比上周 +42%", accentColor: "#2fd6a3" },
    },
  },
  {
    id: "tpl-talk-beam",
    title: "48 层代码光束口播模板",
    category: "口播",
    orientation: "横版",
    tier: "pro",
    badge: "会员专属",
    desc: "商业精调版横屏口播包装：章节进度条、金句药丸高光、证据数字卡与结尾定格 CTA。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_beam.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_001_kanvis_studio.mp4",
    presetComponents: ["KanvisChapterBar", "KanvisPunchPill", "KanvisStatProof", "KanvisEndLockup"],
    componentLabels: ["章节进度条", "金句药丸", "证据数字卡", "结尾定格"],
  },
  {
    id: "tpl-edu-zhixing",
    title: "知行风竖屏深度科普模板",
    category: "知识讲解",
    orientation: "竖版",
    tier: "pro",
    badge: "会员专属",
    desc: "9:16 竖屏深度科普成片方案：人物聚焦运镜、金句药丸、章节大纲时间线零遮挡。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_006_kanvis_video.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisFocusCam", "KanvisPunchPill", "KanvisStepTimeline"],
    componentLabels: ["人物聚焦运镜", "金句药丸", "章节大纲线"],
  },
  {
    id: "tpl-talk-contrast",
    title: "口播观点对比与证据链模板",
    category: "口播",
    orientation: "横版",
    tier: "pro",
    badge: "会员专属",
    desc: "针对干货口播与商业拆解账号：VS 对比卡、排行榜条、折线增长曲线形成完整说服链。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_contrast.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_001_kanvis_studio.mp4",
    presetComponents: ["KanvisVersusCard", "KanvisRankBars", "KanvisGrowthCurve"],
    componentLabels: ["VS 对比卡", "排行榜条", "增长曲线"],
  },
  {
    id: "tpl-visual-terminal",
    title: "3D 终端代码与教程标注模板",
    category: "视觉创意",
    orientation: "横版",
    tier: "pro",
    badge: "会员专属",
    desc: "面向 AI 编程、Skill 演示与硬核教程：3D 终端逐字打命令 + 界面圈选引线标注 + 打字机大字。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/tpl_terminal.jpg",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisTerminal3D", "KanvisUICallout", "KanvisTypeShift"],
    componentLabels: ["3D 终端打字机", "界面引线标注", "打字机大字"],
  },
  {
    id: "tpl-edu-3d",
    title: "学科与 3D 课件知识讲解模板",
    category: "知识讲解",
    orientation: "竖版",
    tier: "pro",
    badge: "会员专属",
    desc: "结合教师备课、物理/化学 3D 互动演示与术语卡、要点钉板、滚轮计数，批量出片。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_014_3d_weather.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisTermCard", "KanvisPinBoard", "KanvisOdometer"],
    componentLabels: ["术语解释卡", "要点钉板", "滚轮计数器"],
  },
];

const CATEGORIES = ["全部", "口播", "知识讲解", "视觉创意", "产品宣传"];

export const TemplateCenterPanel: React.FC<{
  isProEdition: boolean;
  onClose: () => void;
  onApplyTemplate: (tpl: CloudTemplateItem) => void;
  onOpenApiSettings: () => void;
}> = ({ isProEdition, onClose, onApplyTemplate, onOpenApiSettings }) => {
  const [templates, setTemplates] = useState<CloudTemplateItem[]>(FALLBACK_TEMPLATES);
  const [syncLabel, setSyncLabel] = useState("正在同步官网模板库...");
  const [activeCat, setActiveCat] = useState("全部");
  const [activeOrient, setActiveOrient] = useState<"全部" | "横版" | "竖版">("全部");
  const [tierFilter, setTierFilter] = useState<"all" | "free" | "pro">("all");
  const [kw, setKw] = useState("");
  const [previewTpl, setPreviewTpl] = useState<CloudTemplateItem | null>(FALLBACK_TEMPLATES[0]);
  const [unlockPromptTpl, setUnlockPromptTpl] = useState<CloudTemplateItem | null>(null);

  const syncTemplates = () => {
    setSyncLabel("正在同步官网模板...");
    fetch("https://kanvis-chen.github.io/kanvis-site/templates.json?t=" + Date.now())
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
      .then((data) => {
        if (Array.isArray(data?.templates) && data.templates.length > 0) {
          setTemplates(data.templates);
          setPreviewTpl((prev) => prev || data.templates[0]);
          setSyncLabel(`官网云端已同步（${data.version || "最新"}）`);
        } else {
          setSyncLabel("使用内置模板目录");
        }
      })
      .catch(() => {
        setSyncLabel("离线模式（内置模板目录）");
      });
  };

  useEffect(() => {
    syncTemplates();
  }, []);

  const filtered = useMemo(() => {
    const q = kw.trim().toLowerCase();
    return templates.filter((t) => {
      if (activeCat !== "全部" && t.category !== activeCat) return false;
      if (activeOrient !== "全部" && t.orientation !== activeOrient) return false;
      if (tierFilter === "free" && t.tier !== "free") return false;
      if (tierFilter === "pro" && t.tier !== "pro") return false;
      if (q && !(t.title + t.desc + t.category).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [templates, activeCat, activeOrient, tierFilter, kw]);

  const handleUse = (tpl: CloudTemplateItem) => {
    if (tpl.tier === "pro" && !isProEdition) {
      setUnlockPromptTpl(tpl);
      window.open("https://kanvis-chen.github.io/kanvis-site/#detail/002", "_blank", "noopener,noreferrer");
      return;
    }
    onApplyTemplate(tpl);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 900,
        background: "#090d16",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 24px",
          borderBottom: "1px solid #1e293b",
          background: "#0b1120",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 18, fontWeight: 900, color: "#fff" }}>🎬 KANVIS 模板中心</strong>
          <span
            style={{
              fontSize: 12,
              padding: "3px 10px",
              borderRadius: 999,
              background: "rgba(47,214,163,0.12)",
              border: "1px solid rgba(47,214,163,0.35)",
              color: "#6ee7b7",
              fontWeight: 700,
            }}
          >
            ● {syncLabel}
          </span>
          <button
            className="secondary"
            onClick={syncTemplates}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ↻ 立即同步
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            className="secondary"
            onClick={onOpenApiSettings}
            style={{ padding: "7px 12px", fontSize: 12.5 }}
          >
            🔑 关联 API Key
          </button>
          {!isProEdition ? (
            <a
              href="https://kanvis-chen.github.io/kanvis-site/#service/tier999"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                background: "linear-gradient(90deg, #f59e0b, #eab308)",
                color: "#0f172a",
                fontWeight: 800,
                fontSize: 12.5,
                textDecoration: "none",
              }}
            >
              👑 解锁全部商业模板
            </a>
          ) : (
            <span
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                background: "rgba(245,158,11,0.18)",
                border: "1px solid rgba(251,191,36,0.45)",
                color: "#fde68a",
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              👑 999 商业版已解锁
            </span>
          )}
          <button className="primary" onClick={onClose} style={{ padding: "7px 16px", fontSize: 13 }}>
            返回时间轴编辑器 →
          </button>
        </div>
      </div>

      {/* Main Content + Floating Preview */}
      <div style={{ flex: 1, overflowY: "auto", padding: "22px 28px 40px", position: "relative" }}>
        {/* Filter Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setActiveCat(c)}
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  border: activeCat === c ? "1px solid #2fd6a3" : "1px solid #334155",
                  background: activeCat === c ? "rgba(47,214,163,0.16)" : "#111827",
                  color: activeCat === c ? "#6ee7b7" : "#cbd5e1",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {c}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {(["all", "free", "pro"] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTierFilter(tf)}
                style={{
                  padding: "5px 11px",
                  borderRadius: 8,
                  border: tierFilter === tf ? "1px solid #60a5fa" : "1px solid #334155",
                  background: tierFilter === tf ? "rgba(59,130,246,0.18)" : "#111827",
                  color: "#e2e8f0",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {tf === "all" ? "全部版本" : tf === "free" ? "免费体验" : "🔒 会员专属"}
              </button>
            ))}
            {(["全部", "横版", "竖版"] as const).map((o) => (
              <button
                key={o}
                onClick={() => setActiveOrient(o)}
                style={{
                  padding: "5px 11px",
                  borderRadius: 8,
                  border: activeOrient === o ? "1px solid #2fd6a3" : "1px solid #334155",
                  background: activeOrient === o ? "rgba(47,214,163,0.14)" : "#111827",
                  color: "#e2e8f0",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {o === "全部" ? "全部画幅" : o}
              </button>
            ))}
            <input
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder="搜索模板，如 口播、科普..."
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                border: "1px solid #334155",
                background: "#111827",
                color: "#fff",
                fontSize: 12.5,
                width: 190,
              }}
            />
          </div>
        </div>

        {/* Grid + Sticky Video Player */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: previewTpl ? "1fr 380px" : "1fr",
            gap: 22,
            alignItems: "start",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
              gap: 16,
            }}
          >
            {filtered.map((tpl) => {
              const locked = tpl.tier === "pro" && !isProEdition;
              const selected = previewTpl?.id === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => setPreviewTpl(tpl)}
                  style={{
                    background: "#111827",
                    border: selected ? "1.5px solid #2fd6a3" : "1px solid #1e293b",
                    borderRadius: 14,
                    overflow: "hidden",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ position: "relative", aspectRatio: "16/9", background: "#060b16", overflow: "hidden", borderBottom: "1px solid #1e293b" }}>
                      <img
                        src={tpl.cover}
                        alt={tpl.title}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    </div>
                    <div style={{ padding: "12px 14px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8 }}>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            background: locked ? "rgba(245,158,11,0.16)" : "rgba(47,214,163,0.16)",
                            border: locked ? "1px solid rgba(245,158,11,0.4)" : "1px solid rgba(47,214,163,0.4)",
                            color: locked ? "#fcd34d" : "#6ee7b7",
                          }}
                        >
                          {locked ? "🔒 会员专属" : "✓ " + tpl.badge}
                        </span>
                        <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>
                          {tpl.category} · {tpl.orientation}
                        </span>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "#fff", marginBottom: 6 }}>
                        {tpl.title}
                      </div>
                      <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.55, marginBottom: 8 }}>{tpl.desc}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {(tpl.componentLabels ?? tpl.presetComponents).map((label) => (
                          <span
                            key={label}
                            style={{
                              fontSize: 11,
                              padding: "2px 8px",
                              borderRadius: 5,
                              background: "#0b1120",
                              border: "1px solid #1e293b",
                              color: "#cbd5e1",
                            }}
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "10px 14px",
                      borderTop: "1px solid #1e293b",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewTpl(tpl);
                      }}
                      style={{
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: "1px solid #334155",
                        background: "#0b1120",
                        color: "#cbd5e1",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      ▶ 看演示
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUse(tpl);
                      }}
                      style={{
                        flex: 1,
                        padding: "6px 12px",
                        borderRadius: 8,
                        border: "none",
                        background: locked ? "linear-gradient(90deg,#f59e0b,#eab308)" : "#2fd6a3",
                        color: "#0f172a",
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {locked ? "解锁使用 →" : "使用模板 →"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Floating "Now Playing" Preview Panel */}
          {previewTpl ? (
            <div
              style={{
                position: "sticky",
                top: 0,
                background: "#111827",
                border: "1px solid #334155",
                borderRadius: 16,
                overflow: "hidden",
                boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
              }}
            >
              <div
                style={{
                  padding: "10px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid #1e293b",
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 800, color: "#f87171" }}>● 正在放映 · 模板实拍效果</span>
                <button
                  onClick={() => setPreviewTpl(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#94a3b8",
                    cursor: "pointer",
                    fontSize: 14,
                  }}
                >
                  ✕
                </button>
              </div>
              <video
                key={previewTpl.video}
                src={previewTpl.video}
                poster={previewTpl.cover}
                controls
                autoPlay
                muted
                loop
                playsInline
                style={{ width: "100%", aspectRatio: "16/9", background: "#000", display: "block" }}
              />
              <div style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: "#6ee7b7", fontWeight: 700, marginBottom: 4 }}>
                  {previewTpl.category} · {previewTpl.orientation}
                </div>
                <h4 style={{ fontSize: 17, fontWeight: 850, color: "#fff", marginBottom: 6 }}>
                  {previewTpl.title}
                </h4>
                <p style={{ fontSize: 12.5, color: "#cbd5e1", lineHeight: 1.6, marginBottom: 14 }}>
                  {previewTpl.desc}
                </p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => handleUse(previewTpl)}
                    style={{
                      flex: 1,
                      padding: "9px 14px",
                      borderRadius: 9,
                      border: "none",
                      background: previewTpl.tier === "pro" && !isProEdition
                        ? "linear-gradient(90deg,#f59e0b,#eab308)"
                        : "#2fd6a3",
                      color: "#0f172a",
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {previewTpl.tier === "pro" && !isProEdition ? "👑 前往官网解锁 →" : "一键套用此模板 →"}
                  </button>
                  <a
                    href="https://kanvis-chen.github.io/kanvis-site/#detail/002"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: "9px 12px",
                      borderRadius: 9,
                      border: "1px solid #334155",
                      color: "#e2e8f0",
                      fontSize: 12.5,
                      fontWeight: 700,
                      textDecoration: "none",
                    }}
                  >
                    看详情
                  </a>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {unlockPromptTpl ? (
        <div
          onClick={() => setUnlockPromptTpl(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 950,
            background: "rgba(2, 6, 23, 0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#111827",
              border: "1px solid rgba(251, 191, 36, 0.45)",
              borderRadius: 16,
              padding: 22,
              boxShadow: "0 24px 60px rgba(0,0,0,0.65)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800, color: "#fcd34d", marginBottom: 6 }}>
              👑 会员专属商业模板
            </div>
            <h4 style={{ fontSize: 18, fontWeight: 850, color: "#fff", marginBottom: 8 }}>
              「{unlockPromptTpl.title}」需商业版解锁
            </h4>
            <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.65, marginBottom: 16 }}>
              该模板包含 19 张 KANVIS 商业精调卡（{unlockPromptTpl.presetComponents.join("、")}），当前为开源体验版。点击下方按钮前往官网查看完整效果与双版本对比：
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <a
                href="https://kanvis-chen.github.io/kanvis-site/#detail/002"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "linear-gradient(90deg, #f59e0b, #eab308)",
                  color: "#0f172a",
                  fontSize: 13.5,
                  fontWeight: 800,
                  textDecoration: "none",
                }}
              >
                前往官网解锁完整版 →
              </a>
              <button
                onClick={() => setUnlockPromptTpl(null)}
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid #334155",
                  background: "#0b1120",
                  color: "#cbd5e1",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                先体验免费模板
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
