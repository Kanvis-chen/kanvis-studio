import React from "react";
import type { MotionComponentDefinition } from "./local-protocol";

const ProLockedPreview: React.FC<{ title?: string }> = ({ title }) => (
  <div
    style={{
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, rgba(15,23,42,0.92), rgba(30,41,59,0.92))",
      border: "2px dashed rgba(47,214,163,0.65)",
      borderRadius: 24,
      color: "#f8fafc",
      padding: 36,
      textAlign: "center",
      fontFamily: "system-ui, -apple-system, sans-serif",
    }}
  >
    <div style={{ fontSize: 22, fontWeight: 800, color: "#2fd6a3", marginBottom: 10 }}>
      🔒 KANVIS 商业精调卡 · 会员版解锁
    </div>
    <div style={{ fontSize: 32, fontWeight: 900, marginBottom: 12 }}>
      {title || "商业精调动效卡"}
    </div>
    <div style={{ fontSize: 18, color: "#cbd5e1", maxWidth: 640, lineHeight: 1.6 }}>
      开源版已包含 69 种基础模板与完整时间轴导出；19 张商业精调卡（含透明 MOV 预设与免环境一键包）归属 Kanvis 实战圈会员。
    </div>
    <div style={{ marginTop: 18, fontSize: 16, fontWeight: 700, color: "#fde68a" }}>
      👉 官网查看实拍演示与获取方式：https://kanvis-chen.github.io/kanvis-site/#detail/001
    </div>
  </div>
);

const stubDef = (id: string, name: string, description: string, glyph: string): MotionComponentDefinition => ({
  id,
  name: "🔒 " + name,
  description: description + "（商业精调卡 · 前往官网解锁完整版）",
  category: "fx",
  glyph,
  component: () => <ProLockedPreview title={name} />,
  durationInFrames: 150,
  bounds: { x: 0, y: 0, width: 960, height: 420 },
  defaultPosition: { x: 480, y: 330, scale: 1 },
  defaultProps: { title: name },
  propsSchema: {},
});

export const FX_DEFINITIONS: MotionComponentDefinition[] = [
  stubDef("KanvisCaptionBar", "双语字幕层", "常驻字幕：主句 + 英文小字，逐句淡入（lines 由 AI 或演示填充）", "CAP"),
  stubDef("KanvisChapterBar", "章节进度条", "顶部常驻章节条：编号 + 标题 + 细进度线", "CH·01"),
  stubDef("KanvisPinBoard", "要点钉板", "2-4 条要点逐条从右滑入，itemStarts 控制每条出现秒数", "PIN"),
  stubDef("KanvisStatProof", "证据数字卡", "超大数字 count-up + 单位 + 信源行", "87%"),
  stubDef("KanvisGrowthCurve", "增长曲线", "折线描边生长动画 + 端点数值浮标", "↗"),
  stubDef("KanvisPunchPill", "金句药丸", "中央胶囊金句：弹出 + 高光扫过", "❝"),
  stubDef("KanvisTypeShift", "打字机大字", "大字逐字打出 + 光标闪烁 + 英文眉题", "TYPE"),
  stubDef("KanvisBlurFocus", "模糊聚焦", "从失焦到聚焦的句式强调，关键词高亮", "FOCUS"),
  stubDef("KanvisEntityChips", "人物名牌", "左下人物锚定：头像字圆 + 名字 + 身份", "ID"),
  stubDef("KanvisEndLockup", "结尾定格", "收尾锁定：品牌字 + 光线收束 + 行动号召", "END"),
  stubDef("KanvisVersusCard", "左右对比卡", "两方案上下浮入 + 中央 VS 徽章", "VS"),
  stubDef("KanvisTermCard", "术语卡", "术语 + 下划线生长 + 一句解释", "DEF"),
  stubDef("KanvisRankBars", "排行榜条", "多项数据条形生长 + 数值滚动，第一名高亮（名称,数值 用 | 分隔）", "RANK"),
  stubDef("KanvisStepTimeline", "章节大纲时间线", "章节逐条点亮：已讲到的显示标题，未讲到的留空槽（讲到第几章可控）", "STEP"),
  stubDef("KanvisUICallout", "界面标注", "圈住界面区域 + 引线生长 + 标签（教程类标注必备）", "CALL"),
  stubDef("KanvisFocusCam", "人物聚焦运镜", "口播缩到一侧框内（可烤进原片），另一侧要点逐条弹入", "CAM"),
  stubDef("KanvisTerminal3D", "3D 终端打字机", "3D 透视浮屏终端，多色逐字打命令（$命令 #注释 ✓成功 ✗失败）", "T3D"),
  stubDef("KanvisRingMetric", "指标环", "圆环进度注水 + 中心数字滚动 + 单位与说明", "RING"),
  stubDef("KanvisOdometer", "翻牌滚轮计数", "每位数字独立滚轮到位（从个位往高位依次定格）", "ODO"),
  stubDef("KanvisTextBehind", "人物身后大字", "巨型景深标题，形成人在字前、字在身后的立体层次感", "TXT+"),
  stubDef("KanvisSpatialCam", "无限画布大运镜", "多节点大画布虚拟摄像机平滑推进串联，不清场硬切", "CAM+"),
  stubDef("KanvisPunchZoom", "急推高亮卡", "镜头急推放大聚焦 + 荧光笔划过关键词", "PUNCH"),
  stubDef("KanvisFlip3D", "3D 双面翻牌", "卡片绕 Y 轴 180° 翻转，适合旧观念到新结论反转", "3D"),
  stubDef("KanvisStampSlam", "印章砸下微震", "印章高速砸落目标位 + 伴随镜头高频冲击余震", "SLAM"),
  stubDef("KanvisScreenZoom", "截图局部框选", "局部推近放大并画出高亮框与标注标签", "ZOOM"),
  stubDef("KanvisFlowPath", "路径描绘流程图", "SVG 修剪路径绘线 + 流动虚线数据流 + 节点错峰弹入", "FLOW"),
];

export const FX_DEFINITION_IDS = new Set(FX_DEFINITIONS.map((def) => def.id));
