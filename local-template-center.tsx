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
};

const FALLBACK_TEMPLATES: CloudTemplateItem[] = [
  {
    id: "tpl-talk-beam",
    title: "48层代码光束口播模板",
    category: "口播",
    orientation: "横版",
    tier: "free",
    badge: "体验",
    desc: "对齐剪映直觉的横屏口播包装：自动双语字幕、章节进度条、金句药丸与光束节奏点。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_001_studio_latest.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_001_kanvis_studio.mp4",
    presetComponents: ["KanvisCaptionBar", "KanvisChapterBar", "TitleCard"],
  },
  {
    id: "tpl-promo-v3",
    title: "V3 品牌宣传与功能发布模板",
    category: "产品宣传",
    orientation: "横版",
    tier: "free",
    badge: "体验",
    desc: "适合软件发布、AI 工具演示与产品亮点拆解，含指标增长卡与多屏节奏转场。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_002_motion_studio.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisMetricCard", "TitleCard", "StatCounter"],
  },
  {
    id: "tpl-edu-zhixing",
    title: "知行风竖屏深度科普模板",
    category: "知识讲解",
    orientation: "竖版",
    tier: "pro",
    badge: "会员专属",
    desc: "9:16 竖屏深度科普成片方案：人物右上角画中画、卡片时空互斥、纯净字幕零遮挡。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_006_kanvis_video.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisPortraitFocus", "KanvisQuotePill", "KanvisChapterTimeline"],
  },
  {
    id: "tpl-talk-contrast",
    title: "口播观点对比与证据链模板",
    category: "口播",
    orientation: "横版",
    tier: "pro",
    badge: "会员专属",
    desc: "针对干货口播与商业拆解账号：左右对比卡、排行榜条、指标环注水与结尾定格 CTA。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_K06_ladder_pricing.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_001_kanvis_studio.mp4",
    presetComponents: ["KanvisCompareCard", "KanvisRankBars", "KanvisEndCta"],
  },
  {
    id: "tpl-visual-terminal",
    title: "3D 终端代码与教程标注模板",
    category: "视觉创意",
    orientation: "横版",
    tier: "pro",
    badge: "会员专属",
    desc: "面向 AI 编程、Skill 演示与硬核教程：3D 终端逐字打命令 + 界面圈选引线标注。",
    cover: "https://kanvis-chen.github.io/kanvis-site/assets/cover_003_drafts.png",
    video: "https://kanvis-chen.github.io/kanvis-site/assets/demo_002_motion_v3.mp4",
    presetComponents: ["KanvisTerminal3D", "KanvisUiCallout", "KanvisTypewriter"],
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
      window.open("https://kanvis-chen.github.io/kanvis-site/#service/tier999", "_blank", "noopener,noreferrer");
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
                    <div style={{ position: "relative", aspectRatio: "16/9", background: "#020617", overflow: "hidden" }}>
                      <img
                        src={tpl.cover}
                        alt={tpl.title}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          top: 8,
                          left: 8,
                          padding: "3px 8px",
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 800,
                          background: locked ? "rgba(245,158,11,0.92)" : "rgba(16,185,129,0.92)",
                          color: "#0f172a",
                        }}
                      >
                        {locked ? "🔒 会员专属" : "✓ " + tpl.badge}
                      </span>
                      <span
                        style={{
                          position: "absolute",
                          top: 8,
                          right: 8,
                          padding: "2px 8px",
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          background: "rgba(15,23,42,0.8)",
                          color: "#e2e8f0",
                        }}
                      >
                        {tpl.orientation}
                      </span>
                    </div>
                    <div style={{ padding: "12px 14px" }}>
                      <div style={{ fontSize: 11, color: "#6ee7b7", fontWeight: 700, marginBottom: 4 }}>
                        {tpl.category}
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "#fff", marginBottom: 6 }}>
                        {tpl.title}
                      </div>
                      <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.55 }}>{tpl.desc}</div>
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
    </div>
  );
};
