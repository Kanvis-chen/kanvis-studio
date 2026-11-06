// Kanvis Video Copyright (c) 2026 Kanvis Chen MIT License - https://opensource.org/licenses/MIT
import type { MotionCatalogItem, MotionPropSchema } from "./motion-protocol.js";

type Seed = readonly [id: string, name: string, description: string];

const GROUPS: ReadonlyArray<readonly [category: string, seeds: readonly Seed[]]> = [
  ["metric", [
    ["MetricFocus", "核心数字", "核心数字与解释标签"], ["SpeedGauge", "动态码表", "速度和完成率仪表"], ["CounterTicker", "滚动计数器", "快速滚动的累计数字"],
    ["StatGrid", "指标矩阵", "多指标信息矩阵"], ["ProgressRing", "环形进度", "环形完成率和阶段反馈"], ["DeltaBadge", "涨跌标签", "环比、同比和涨跌提示"],
    ["Countdown", "倒计时", "倒计时和阶段切换"], ["MetricBar", "条形指标图", "紧凑型条形指标和目标刻度"], ["SegmentedMeter", "分段能量条", "分段式容量和性能指示"],
    ["DualMetricBar", "双向对比条", "双向指标差异和竞争关系"], ["FlipCounter", "翻牌数字", "机械翻牌式核心数字"], ["WaveformMetric", "波形指标", "连续波形和实时读数"],
    ["LiquidGauge", "液态仪表", "液态填充式完成率"], ["RadialTicks", "HUD刻度环", "科技HUD刻度与中心读数"], ["PulseMetric", "实时脉冲", "心电式实时状态脉冲"],
  ]],
  ["chart", [
    ["CompareSplit", "左右对比", "两种方案左右对照"], ["BarChart", "柱状图", "横向或纵向柱状图"], ["LineTrend", "折线趋势", "数据趋势与拐点"],
    ["AreaTrend", "面积趋势", "带面积填充的趋势图"], ["DonutShare", "占比环图", "类别占比与构成"], ["RadarProfile", "能力雷达", "多维能力雷达图"],
    ["Leaderboard", "排行榜", "排行和名次变化"], ["BeforeAfter", "前后对照", "优化前后效果对照"], ["MatrixQuadrant", "二维象限", "二维坐标和象限定位"],
  ]],
  ["text", [
    ["TitleReveal", "章节标题", "章节标题揭示"], ["LowerThird", "人物信息条", "人物或术语下三分之一"], ["QuoteLockup", "金句卡", "金句定格与观点强调"],
    ["KeywordBurst", "关键词爆发", "高冲击关键词动画"], ["BulletStack", "逐条要点", "逐条出现的内容要点"], ["CaptionHighlight", "字幕高亮", "字幕关键词高亮"],
    ["DefinitionCard", "概念定义", "概念和术语解释"], ["QuestionCard", "问题卡", "问题抛出和悬念建立"], ["ChapterMarker", "章节标记", "章节编号与阅读进度"],
  ]],
  ["media", [
    ["ImageFrame", "图片框", "图片框、角标和扫描线"], ["EvidenceCard", "证据卡", "截图、论文和官网证据"], ["DeviceMockup", "设备模型", "手机或电脑设备框"],
    ["GalleryStrip", "多图画廊", "多图胶片带展示"], ["MagnifierCallout", "局部放大", "局部细节放大标注"], ["SourceCitation", "信源脚注", "来源与引用脚注卡"], ["VideoInset", "画中画", "画中画视频窗口"],
  ]],
  ["structure", [
    ["StepFlow", "步骤流", "顺序步骤与执行流程"], ["TimelineRail", "事件时间线", "事件节点与时间推进"], ["ArchitectureMap", "架构图", "系统模块和连接关系"],
    ["FunnelChart", "漏斗图", "漏斗转化与筛选过程"], ["DecisionTree", "决策树", "判断条件和分支"], ["CauseEffect", "因果链", "原因、机制和结果"],
    ["Roadmap", "路线图", "阶段路线和里程碑"], ["Checklist", "检查清单", "任务和完成状态"],
  ]],
  ["interface", [
    ["TerminalWindow", "终端窗口", "终端命令演示"], ["CodeSnippet", "代码片段", "代码片段聚焦"], ["DashboardPanel", "仪表盘面板", "仪表盘信息面板"], ["StatusMonitor", "状态监控", "系统状态监控"],
    ["NotificationToast", "通知浮层", "消息通知与状态变化"], ["SearchBarDemo", "搜索演示", "搜索输入与结果交互"], ["AIAgentFlow", "AI Agent调用链", "智能体与工具调用链"], ["DataPacket", "数据流", "数据流与节点传输"],
  ]],
  ["spatial", [
    ["MapPin", "地图点位", "地图点位与路线"], ["OrbitDiagram", "轨道关系", "轨道式层级关系"], ["CoordinateGrid", "坐标网格", "科技坐标网格"], ["SafeAreaGuide", "安全区提示", "视频安全区域提示"], ["FocusReticle", "扫描锁定", "目标框与扫描锁定"],
  ]],
  ["brand", [
    ["LogoReveal", "品牌揭示", "品牌标识揭示"], ["GlassPanel", "玻璃面板", "玻璃质感信息卡"], ["NeonDivider", "霓虹分隔", "霓虹章节分隔"], ["WipeTransition", "方向擦除", "方向擦除转场"],
    ["MaskReveal", "遮罩揭示", "遮罩动画揭示"], ["ParticleField", "粒子背景", "粒子动态背景"], ["ScanTransition", "扫描转场", "扫描线转场"], ["EndLockup", "结尾锁定", "结尾锁定与行动提示"],
  ]],
];

const commonSchema: Record<string, MotionPropSchema> = {
  title: { type: "text", label: "标题" }, subtitle: { type: "text", label: "说明" }, value: { type: "text", label: "数值" },
  item1: { type: "text", label: "内容1" }, item2: { type: "text", label: "内容2" }, item3: { type: "text", label: "内容3" },
  accentColor: { type: "color", label: "主色" }, backgroundOpacity: { type: "number", label: "背景透明度", min: 0, max: 1, step: 0.05 },
};

export const STANDARD_MOTION_CATALOG: MotionCatalogItem[] = GROUPS.flatMap(([category, seeds]) => seeds.map(([id, name, description]) => ({
  id, name, category, description, source: "built-in" as const, durationFrames: category === "brand" ? 60 : 90,
  defaultProps: { title: name, subtitle: description, value: category === "metric" ? "87%" : "", item1: "要点一", item2: "要点二", item3: "要点三", accentColor: "#35e6c4", backgroundOpacity: 0.82 },
  propsSchema: commonSchema,
})));

