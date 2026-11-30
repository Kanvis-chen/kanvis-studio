import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { Player, type PlayerRef } from "@remotion/player";
import { AbsoluteFill, OffthreadVideo, Sequence } from "remotion";
import {
  getMotionComponents,
  getMotionTimeline,
  getNumberExport,
  type MotionComponentDefinition,
  type MotionInstance,
  type MotionModule,
  type MotionPropSchema,
} from "./local-protocol";
import {
  BUILT_IN_CATALOG,
  BUILT_IN_COMPONENT_COUNT,
  BUILT_IN_COMPONENT_IDS,
  isBuiltInDefinition,
  mergeWithBuiltInDefinitions,
} from "./local-builtins";
import { FX_DEFINITIONS } from "./local-fx-cards";
import {
  TemplateCenterPanel,
  type CloudTemplateItem,
} from "./local-template-center";
import "./local-styles.css";

type Notice = { tone: "ok" | "error" | "info"; text: string } | null;

type ComponentHistoryItem = {
  id: string;
  name: string;
  importedAt: string;
  sourceIncludesVideo: boolean;
};

type ProjectHistoryItem = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  videoName: string;
  componentName: string;
  instanceCount: number;
};

type ProjectSnapshot = {
  version: 1;
  name: string;
  activeComponentId?: string;
  componentName?: string;
  sourceIncludesVideo?: boolean;
  videoName?: string;
  videoUrl?: string;
  videoDuration?: number;
  instances: MotionInstance[];
  currentFrame?: number;
  theme?: "dark" | "light";
  timelineHeight?: number;
  createdAt?: string;
  updatedAt?: string;
};

type RenderProgressState = {
  jobId: string;
  status:
    | "queued"
    | "bundling"
    | "preparing"
    | "rendering"
    | "completed"
    | "failed";
  stage: string;
  progress: number;
  renderedFrames: number;
  encodedFrames: number;
  totalFrames: number;
  estimatedRemainingMs: number | null;
};

type ContextMenuState = {
  x: number;
  y: number;
  source: "preview" | "timeline";
  instanceIds: string[];
};

type MarqueeRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

let instanceSequence = 0;

const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;
};

const formatRenderRemaining = (milliseconds: number | null) => {
  if (!milliseconds || milliseconds <= 0) return "正在估算剩余时间";
  const totalSeconds = Math.max(1, Math.round(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0
    ? `预计还需 ${minutes} 分 ${seconds} 秒`
    : `预计还需 ${seconds} 秒`;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const createInstanceId = (componentId: string) => {
  instanceSequence += 1;
  return `${componentId}-${Date.now()}-${instanceSequence}`;
};

/* 时间轴色块按组件类别着色，一眼看出类型搭配 */
const CATEGORY_CLIP_COLORS: Record<string, [string, string]> = {
  fx: ["#46e8b4", "#22b98c"],
  metric: ["#8ab6f2", "#4c7dd9"],
  chart: ["#eccf7d", "#c79a35"],
  text: ["#8ad8c2", "#3ba98a"],
  media: ["#d9a8f0", "#a568cc"],
  structure: ["#f0a89f", "#d4736a"],
  tech: ["#a3b8cf", "#6c85a3"],
  spatial: ["#a8e6cf", "#5cc49a"],
  brand: ["#ffd9a0", "#e0a850"],
  custom: ["#c9d6d0", "#8fa39b"],
  legacy: ["#c9d6d0", "#8fa39b"],
};

const defaultsFromDefinition = (definition: MotionComponentDefinition) => {
  const schemaDefaults = Object.fromEntries(
    Object.entries(definition.propsSchema).map(([key, schema]) => [
      key,
      schema.default,
    ]),
  );
  return { ...schemaDefaults, ...definition.defaultProps };
};

const createInstance = (
  definition: MotionComponentDefinition,
  startFrame: number,
  totalFrames: number,
  overrides: Partial<MotionInstance> = {},
): MotionInstance => {
  const safeStart = clamp(
    Math.round(startFrame),
    0,
    Math.max(0, totalFrames - 1),
  );
  const maxDuration = Math.max(3, totalFrames - safeStart);
  return {
    id: createInstanceId(definition.id),
    componentId: definition.id,
    startFrame: safeStart,
    durationInFrames: clamp(
      Math.round(overrides.durationInFrames ?? definition.durationInFrames),
      3,
      maxDuration,
    ),
    position: {
      ...definition.defaultPosition,
      ...(overrides.position ?? {}),
    },
    backgroundOpacity: clamp(overrides.backgroundOpacity ?? 0.95, 0, 1),
    props: {
      ...defaultsFromDefinition(definition),
      ...(overrides.props ?? {}),
    },
  };
};

type StudioPreviewProps = {
  videoUrl: string;
  sourceIncludesVideo: boolean;
  definitions: MotionComponentDefinition[];
  instances: MotionInstance[];
};

const StudioPreviewComposition = ({
  videoUrl,
  sourceIncludesVideo,
  definitions,
  instances,
}: StudioPreviewProps) => {
  const previewDefinitionMap = useMemo(
    () => new Map(definitions.map((definition) => [definition.id, definition])),
    [definitions],
  );

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0f0d" }}>
      {videoUrl ? <OffthreadVideo src={videoUrl} volume={1} /> : null}
      {sourceIncludesVideo && !videoUrl ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            color: "#7e918a",
            fontFamily: "Inter, PingFang SC, sans-serif",
            fontSize: 48,
          }}
        >
          请先导入这个组件包使用的原视频
        </AbsoluteFill>
      ) : (
        instances.map((instance) => {
          const definition = previewDefinitionMap.get(instance.componentId);
          if (!definition) return null;
          const Comp = definition.component;
          return (
            <Sequence
              key={instance.id}
              from={instance.startFrame}
              durationInFrames={Math.max(3, instance.durationInFrames)}
            >
              <AbsoluteFill
                style={{
                  transform: `translate(${instance.position.x}px, ${instance.position.y}px) scale(${instance.position.scale})`,
                  transformOrigin: "0 0",
                }}
              >
                <Comp
                  {...instance.props}
                  videoSrc={videoUrl}
                  hideVideo={sourceIncludesVideo}
                  backgroundOpacity={instance.backgroundOpacity}
                  instanceDuration={instance.durationInFrames}
                />
              </AbsoluteFill>
            </Sequence>
          );
        })
      )}
    </AbsoluteFill>
  );
};

const buildDemoInstances = (
  defMap: Map<string, MotionComponentDefinition>,
  totalFrames: number,
  fpsValue: number,
  proEdition: boolean,
): MotionInstance[] => {
  const total = Math.max(fpsValue * 8, totalFrames);
  const at = (seconds: number) => Math.round(seconds * fpsValue);
  const proIds = [
    "KanvisChapterBar",
    "KanvisPunchPill",
    "KanvisStatProof",
    "KanvisGrowthCurve",
    "KanvisEndLockup",
  ];
  if (proEdition && proIds.every((id) => defMap.has(id))) {
    return [
      {
        ...createInstance(defMap.get("KanvisChapterBar")!, 0, total, {
          durationInFrames: total,
        }),
        position: { x: 180, y: 60, scale: 1 },
        props: {
          ...defaultsFromDefinition(defMap.get("KanvisChapterBar")!),
          title: "KANVIS 演示章节",
          chapterIndex: 1,
          chapterTotal: 3,
          progress: 0.42,
        },
      },
      {
        ...createInstance(defMap.get("KanvisPunchPill")!, at(1.2), total, {
          durationInFrames: at(4.5),
        }),
        position: { x: 370, y: 430, scale: 1 },
        props: {
          ...defaultsFromDefinition(defMap.get("KanvisPunchPill")!),
          title: "动效提前做好，AI 只挑卡",
        },
      },
      {
        ...createInstance(defMap.get("KanvisStatProof")!, at(5.5), total, {
          durationInFrames: at(4.5),
        }),
        position: { x: 650, y: 360, scale: 1 },
        props: {
          ...defaultsFromDefinition(defMap.get("KanvisStatProof")!),
          title: "导出效率",
          value: "9.6×",
          subtitle: "对比逐帧改代码的工作流",
        },
      },
      {
        ...createInstance(defMap.get("KanvisGrowthCurve")!, at(10.5), total, {
          durationInFrames: at(4.5),
        }),
        position: { x: 620, y: 340, scale: 1 },
        props: {
          ...defaultsFromDefinition(defMap.get("KanvisGrowthCurve")!),
          title: "更新频率",
          value: "+240%",
        },
      },
      {
        ...createInstance(defMap.get("KanvisEndLockup")!, at(15.5), total, {
          durationInFrames: Math.max(3, total - at(15.5)),
        }),
        position: { x: 420, y: 320, scale: 1 },
        props: {
          ...defaultsFromDefinition(defMap.get("KanvisEndLockup")!),
          title: "KANVIS",
          subtitle: "拖动任何卡片，五秒见效",
        },
      },
    ];
  }

  const ossSpecs: Array<{
    id: string;
    from: number;
    dur: number;
    x: number;
    y: number;
    scale: number;
    props: Record<string, unknown>;
  }> = [
    {
      id: "RadialTicks",
      from: 0,
      dur: at(4.5),
      x: 70,
      y: 120,
      scale: 0.9,
      props: {
        title: "KANVIS V3 引擎",
        value: "96%",
        subtitle: "开箱即用 · 拖拽编辑",
        accentColor: "#2fd6a3",
      },
    },
    {
      id: "FlipCounter",
      from: at(4.0),
      dur: at(5.0),
      x: 70,
      y: 220,
      scale: 0.9,
      props: {
        title: "内置动效组件",
        value: "69",
        subtitle: "可自定义改字调色",
        accentColor: "#38bdf8",
      },
    },
    {
      id: "CompareSplit",
      from: at(9.0),
      dur: at(5.5),
      x: 70,
      y: 190,
      scale: 0.85,
      props: {
        title: "工作流对比",
        item1: "手写关键帧",
        item2: "AI 挑选动效卡",
        value: "10×",
      },
    },
    {
      id: "LineTrend",
      from: at(14.5),
      dur: at(5.5),
      x: 1220,
      y: 200,
      scale: 0.88,
      props: {
        title: "完播率提升",
        value: "+240%",
        subtitle: "RETENTION BOOST",
      },
    },
    {
      id: "StatGrid",
      from: at(20.0),
      dur: Math.max(3, total - at(20.0)),
      x: 1300,
      y: 180,
      scale: 0.85,
      props: {
        title: "内置能力",
        value: "69 种",
        item1: "Remotion 引擎",
        item2: "30/60fps 导出",
        item3: "自定义代码",
      },
    },
  ];
  const result: MotionInstance[] = [];
  for (const spec of ossSpecs) {
    const def = defMap.get(spec.id);
    if (!def) continue;
    result.push({
      ...createInstance(def, spec.from, total, { durationInFrames: spec.dur }),
      position: { x: spec.x, y: spec.y, scale: spec.scale },
      props: {
        ...defaultsFromDefinition(def),
        ...spec.props,
      },
    });
  }
  return result;
};

const App = () => {
  const playerRef = useRef<PlayerRef>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const componentInput = useRef<HTMLInputElement>(null);
  const srtInput = useRef<HTMLInputElement>(null);
  const activeComponentIdRef = useRef("");
  const workspaceReadyRef = useRef(false);
  const [motionModule, setMotionModule] = useState<MotionModule | null>(null);
  const [definitions, setDefinitions] = useState<MotionComponentDefinition[]>(
    [],
  );
  const [instances, setInstances] = useState<MotionInstance[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState("");
  const [selectedInstanceIds, setSelectedInstanceIds] = useState<string[]>([]);
  const [componentName, setComponentName] = useState("本地示例动效");
  const [componentHistory, setComponentHistory] = useState<
    ComponentHistoryItem[]
  >([]);
  const [activeComponentId, setActiveComponentIdState] = useState("");
  const [projects, setProjects] = useState<ProjectHistoryItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState("");
  const [projectName, setProjectName] = useState("未命名项目");
  const [draftStatus, setDraftStatus] = useState<
    "loading" | "saving" | "saved" | "error"
  >("loading");
  const [savingProject, setSavingProject] = useState(false);
  const [videoName, setVideoName] = useState("尚未导入视频");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDuration, setVideoDuration] = useState(6);
  const [notice, setNotice] = useState<Notice>(null);
  const [templateCenterOpen, setTemplateCenterOpen] = useState(false);
  const [aiDemoStatus, setAiDemoStatus] = useState<string>("");
  const isProEdition = useMemo(
    () => !FX_DEFINITIONS[0]?.name?.startsWith("🔒"),
    [],
  );
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kanvis_studio_api_cfg") || "{}").baseUrl || "https://maxapi.vip/v1";
    } catch { return "https://maxapi.vip/v1"; }
  });
  const [apiKey, setApiKey] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kanvis_studio_api_cfg") || "{}").apiKey || "";
    } catch { return ""; }
  });
  const [apiModel, setApiModel] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kanvis_studio_api_cfg") || "{}").model || "claude-sonnet-4-20250514";
    } catch { return "claude-sonnet-4-20250514"; }
  });
  const saveApiSettings = () => {
    localStorage.setItem(
      "kanvis_studio_api_cfg",
      JSON.stringify({ baseUrl: apiBaseUrl.trim(), apiKey: apiKey.trim(), model: apiModel.trim() }),
    );
    setApiSettingsOpen(false);
    setNotice({ tone: "ok", text: "API 接口配置已保存到本机浏览器" });
  };
  const applyCloudTemplate = (tpl: CloudTemplateItem) => {
    const matched = tpl.presetComponents
      .map((id) => definitions.find((d) => d.id === id))
      .filter((d): d is MotionComponentDefinition => Boolean(d));
    const chosen = matched.length > 0 ? matched : definitions.slice(0, 3);
    const total = Math.max(fps * 8, durationInFrames);
    const created: MotionInstance[] = chosen.map((def, idx) => {
      const start = Math.min(total - 3, idx * Math.round(fps * 4));
      const flankX = idx % 2 === 0 ? 70 : 1240;
      const flankY = 140 + (idx % 2) * 40;
      return {
        ...createInstance(def, start, total, {
          durationInFrames: Math.min(Math.round(fps * 4.5), Math.max(3, total - start)),
          props: {
            ...(tpl.presetProps?.[def.id] ?? {}),
          },
        }),
        position: { x: flankX, y: flankY, scale: 0.88 },
      };
    });
    commitInstances(created);
    if (created[0]) {
      selectOnlyInstance(created[0].id);
      const previewAt = Math.min(total - 1, created[0].startFrame + 24);
      setCurrentFrame(previewAt);
      playerRef.current?.seekTo(previewAt);
    }
    setTemplateCenterOpen(false);
    setNotice({ tone: "ok", text: `已切换为模板「${tpl.title}」（共 ${created.length} 个可编辑动效层，可 Ctrl+Z 撤销）` });
  };
  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] =
    useState<RenderProgressState | null>(null);
  const [renderResult, setRenderResult] = useState<{
    fileName: string;
    downloadUrl: string;
    outputLocation: string;
  } | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [sourceIncludesVideo, setSourceIncludesVideo] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [timelineMarquee, setTimelineMarquee] =
    useState<MarqueeRect | null>(null);
  const [timelineHeight, setTimelineHeight] = useState(230);
  const [openCatalogCategories, setOpenCatalogCategories] = useState<string[]>([
    "fx",
  ]);
  const [historyStack, setHistoryStack] = useState<MotionInstance[][]>([]);
  const [redoStack, setRedoStack] = useState<MotionInstance[][]>([]);
  const [exportMode, setExportMode] = useState<
    "composite" | "overlay-prores" | "overlay-webm"
  >("composite");
  const [lintPanelOpen, setLintPanelOpen] = useState(false);
  const [lintIgnored, setLintIgnored] = useState<string[]>([]);
  const [srtSummary, setSrtSummary] = useState("");
  const [snapLines, setSnapLines] = useState<{ v: boolean; h: boolean }>({
    v: false,
    h: false,
  });

  const setActiveComponentId = useCallback((id: string) => {
    activeComponentIdRef.current = id;
    setActiveComponentIdState(id);
  }, []);

  const fps = motionModule
    ? getNumberExport(
        motionModule,
        ["WECHAT_VIDEO_FPS", "LOCAL_COMPONENT_FPS", "FPS"],
        30,
      )
    : 30;
  const sourceFrames = motionModule
    ? getNumberExport(
        motionModule,
        [
          "WECHAT_VIDEO_DURATION_IN_FRAMES",
          "LOCAL_COMPONENT_DURATION_IN_FRAMES",
          "DURATION_IN_FRAMES",
        ],
        Math.round(videoDuration * fps),
      )
    : Math.round(videoDuration * fps);
  const durationInFrames = Math.max(
    1,
    videoUrl ? Math.round(videoDuration * fps) : sourceFrames,
  );
  const timelineSeconds = durationInFrames / fps;
  const playheadPercent =
    (currentFrame / Math.max(1, durationInFrames - 1)) * 100;

  const definitionMap = useMemo(
    () => new Map(definitions.map((definition) => [definition.id, definition])),
    [definitions],
  );
  const selectedInstance =
    instances.find((instance) => instance.id === selectedInstanceId) ?? null;
  const selectedDefinition = selectedInstance
    ? definitionMap.get(selectedInstance.componentId) ?? null
    : null;
  const selectedInstanceIdSet = useMemo(
    () => new Set(selectedInstanceIds),
    [selectedInstanceIds],
  );
  const customDefinitions = useMemo(
    () =>
      definitions.filter(
        (definition) =>
          !BUILT_IN_COMPONENT_IDS.has(definition.id) &&
          !isBuiltInDefinition(definition),
      ),
    [definitions],
  );
  const catalogDefinitionMap = useMemo(() => {
    const resolved = new Map<string, MotionComponentDefinition>();
    for (const category of BUILT_IN_CATALOG) {
      for (const item of category.items) {
        const candidates = item.ids.flatMap((id) => {
          const definition = definitionMap.get(id);
          return definition ? [definition] : [];
        });
        const definition =
          candidates.find((candidate) => !isBuiltInDefinition(candidate)) ??
          candidates[0];
        if (definition) resolved.set(item.ids[0], definition);
      }
    }
    return resolved;
  }, [definitionMap]);
  const selectOnlyInstance = useCallback((instanceId: string) => {
    setSelectedInstanceId(instanceId);
    setSelectedInstanceIds(instanceId ? [instanceId] : []);
    // 选中实例后把焦点从输入框移开，避免被全局快捷键（Delete 等）的输入框拦截逻辑挡掉。
    // 这样「点特效 → 按 Delete」必定生效；而在输入框专心编辑文字时按 Delete 仍正常删字。
    if (instanceId) {
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable)
      ) {
        el.blur();
      }
    }
  }, []);

  /* ---- 撤销 / 重做 ---- */
  const instancesRef = useRef<MotionInstance[]>([]);
  useEffect(() => {
    instancesRef.current = instances;
  }, [instances]);
  const definitionMapRef = useRef(definitionMap);
  useEffect(() => {
    definitionMapRef.current = definitionMap;
  }, [definitionMap]);

  const pushHistory = useCallback(() => {
    setHistoryStack((stack) => [...stack.slice(-49), instancesRef.current]);
    setRedoStack([]);
  }, []);

  const commitInstances = useCallback(
    (
      next: MotionInstance[] | ((current: MotionInstance[]) => MotionInstance[]),
    ) => {
      pushHistory();
      setInstances((current) =>
        typeof next === "function" ? next(current) : next,
      );
    },
    [pushHistory],
  );

  const undo = useCallback(() => {
    setHistoryStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((redo) => [...redo, instancesRef.current]);
      setInstances(previous);
      return stack.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setHistoryStack((history) => [...history, instancesRef.current]);
      setInstances(next);
      return stack.slice(0, -1);
    });
  }, []);

  const refreshHistory = useCallback(async () => {
    const response = await fetch("/api/component-history");
    const data = await response.json();
    if (response.ok) setComponentHistory(data.history ?? []);
  }, []);

  const applyModule = useCallback(
    (
      loaded: MotionModule,
      options: {
        sourceIncludesVideo: boolean;
        componentName: string;
        totalFrames: number;
        restoredInstances?: MotionInstance[];
        restoredFrame?: number;
        autoLoadDemo?: boolean;
      },
    ) => {
      const loadedFps = getNumberExport(
        loaded,
        ["WECHAT_VIDEO_FPS", "LOCAL_COMPONENT_FPS", "FPS"],
        30,
      );
      const loadedFrames = getNumberExport(
        loaded,
        [
          "WECHAT_VIDEO_DURATION_IN_FRAMES",
          "LOCAL_COMPONENT_DURATION_IN_FRAMES",
          "DURATION_IN_FRAMES",
        ],
        options.totalFrames,
      );
      const totalFrames = Math.max(1, options.totalFrames || loadedFrames);
      const importedDefinitions = getMotionComponents(loaded, loadedFrames);
      const nextDefinitions =
        mergeWithBuiltInDefinitions(importedDefinitions);
      const hasRestoredInstances = Array.isArray(options.restoredInstances);
      const restoredInstances = (options.restoredInstances ?? []).flatMap(
        (savedInstance) => {
          const definition = nextDefinitions.find(
            (candidate) => candidate.id === savedInstance.componentId,
          );
          if (!definition) return [];
          const restored = createInstance(
            definition,
            savedInstance.startFrame,
            totalFrames,
            {
              durationInFrames: savedInstance.durationInFrames,
              position: savedInstance.position,
              backgroundOpacity: savedInstance.backgroundOpacity,
              props: savedInstance.props,
            },
          );
          return [
            {
              ...restored,
              id:
                typeof savedInstance.id === "string" && savedInstance.id
                  ? savedInstance.id
                  : restored.id,
            },
          ];
        },
      );
      const presets = getMotionTimeline(loaded);
      const presetInstances = presets.flatMap((preset) => {
        const definition = nextDefinitions.find(
          (candidate) => candidate.id === preset.componentId,
        );
        if (!definition) return [];
        return [
          createInstance(definition, preset.startFrame ?? 0, totalFrames, {
            durationInFrames:
              preset.durationInFrames && preset.durationInFrames > 0
                ? preset.durationInFrames
                : definition.durationInFrames,
            position: {
              ...definition.defaultPosition,
              ...(preset.position ?? {}),
            },
            backgroundOpacity: preset.backgroundOpacity,
            props: preset.props,
          }),
        ];
      });
      const nextInstances =
        options.autoLoadDemo
          ? buildDemoInstances(
              new Map(nextDefinitions.map((d) => [d.id, d])),
              totalFrames,
              loadedFps,
              isProEdition,
            )
          : hasRestoredInstances
            ? restoredInstances
            : presetInstances;
      if (
        !hasRestoredInstances &&
        nextInstances.length === 0 &&
        nextDefinitions[0]
      ) {
        nextInstances.push(
          createInstance(nextDefinitions[0], 0, totalFrames, {
            durationInFrames: Math.min(
              nextDefinitions[0].durationInFrames,
              totalFrames,
            ),
          }),
        );
      }
      setMotionModule(loaded);
      setDefinitions(nextDefinitions);
      setInstances(nextInstances);
      setSelectedInstanceId(nextInstances[0]?.id ?? "");
      setSelectedInstanceIds(
        nextInstances[0]?.id ? [nextInstances[0].id] : [],
      );
      setSourceIncludesVideo(options.sourceIncludesVideo);
      setComponentName(options.componentName);
      setCurrentFrame((frame) =>
        clamp(options.restoredFrame ?? frame, 0, totalFrames - 1),
      );
      if (loadedFps !== fps) playerRef.current?.seekTo(0);
    },
    [fps],
  );

  const loadModuleUrl = useCallback(
    async (
      url: string,
      options: {
        sourceIncludesVideo: boolean;
        componentName: string;
        totalFrames: number;
        restoredInstances?: MotionInstance[];
        restoredFrame?: number;
        autoLoadDemo?: boolean;
      },
    ) => {
      const loaded = (await import(/* @vite-ignore */ url)) as MotionModule;
      applyModule(loaded, options);
      return loaded;
    },
    [applyModule],
  );

  useEffect(() => {
    Promise.all([
      fetch("/api/component").then((response) => response.json()),
      fetch("/api/state").then((response) => response.json()),
      fetch("/api/component-history").then((response) => response.json()),
    ])
      .then(async ([component, state, history]) => {
        const draft = state.workspaceDraft as ProjectSnapshot | undefined;
        const canRestoreDraft = Boolean(
          draft &&
            (!draft.activeComponentId ||
              draft.activeComponentId === state.activeComponentId),
        );
        const storedDuration =
          Number(canRestoreDraft ? draft?.videoDuration : state.videoDuration) >
          0
            ? Number(
                canRestoreDraft ? draft?.videoDuration : state.videoDuration,
              )
            : 6;
        const storedVideoName = canRestoreDraft
          ? draft?.videoName
          : state.videoName;
        const storedVideoUrl = canRestoreDraft
          ? draft?.videoUrl
          : state.videoUrl;
        const isFirstOpen =
          !storedVideoUrl &&
          (!canRestoreDraft || !(draft?.instances?.length));
        const effectiveDuration = isFirstOpen ? 116 : storedDuration;
        const effectiveVideoUrl = isFirstOpen
          ? "/assets/demo_v3.mp4"
          : storedVideoUrl;
        const effectiveVideoName = isFirstOpen
          ? "AI代码可视化剪辑工作台_数字人演示.mp4"
          : storedVideoName;
        if (effectiveVideoName) setVideoName(effectiveVideoName);
        if (effectiveVideoUrl) {
          setVideoUrl(
            `${String(effectiveVideoUrl).split("?")[0]}?t=${Date.now()}`,
          );
        }
        setVideoDuration(effectiveDuration);
        setComponentHistory(history.history ?? []);
        setProjects(state.projectHistory ?? []);
        setActiveProjectId(state.activeProjectId ?? "");
        setProjectName(
          draft?.name ??
            (state.projectHistory ?? []).find(
              (item: ProjectHistoryItem) =>
                item.id === state.activeProjectId,
            )?.name ??
            "未命名项目",
        );
        if (draft?.theme === "light") setTheme("light");
        if (Number(draft?.timelineHeight) >= 180) {
          setTimelineHeight(Number(draft?.timelineHeight));
        }
        setActiveComponentId(state.activeComponentId ?? "");
        await loadModuleUrl(component.moduleUrl, {
          sourceIncludesVideo: isFirstOpen
            ? false
            : Boolean(
                (canRestoreDraft
                  ? draft?.sourceIncludesVideo
                  : state.sourceIncludesVideo) ?? component.sourceIncludesVideo,
              ),
          componentName:
            (canRestoreDraft ? draft?.componentName : state.componentName) ??
            "本地示例动效",
          totalFrames: Math.round(effectiveDuration * 30),
          restoredInstances: canRestoreDraft ? draft?.instances : undefined,
          restoredFrame: isFirstOpen
            ? 45
            : canRestoreDraft
              ? draft?.currentFrame
              : undefined,
          autoLoadDemo: isFirstOpen,
        });
        workspaceReadyRef.current = true;
        setDraftStatus("saved");
      })
      .catch((error) =>
        setNotice({ tone: "error", text: `加载组件失败：${error.message}` }),
      );
  }, [loadModuleUrl, setActiveComponentId]);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const state = await fetch("/api/state").then((response) =>
          response.json(),
        );
        if (
          state.activeComponentId &&
          state.activeComponentId !== activeComponentIdRef.current
        ) {
          setActiveComponentId(state.activeComponentId);
          const component = await fetch("/api/component").then((response) =>
            response.json(),
          );
          await loadModuleUrl(component.moduleUrl, {
            sourceIncludesVideo: Boolean(component.sourceIncludesVideo),
            componentName: state.componentName ?? "自动导入组件",
            totalFrames: durationInFrames,
          });
          await refreshHistory();
          setNotice({
            tone: "ok",
            text: `已自动导入 ${state.componentName ?? "Remotion 组件包"}。`,
          });
        }
      } catch {
        // The local service may be restarting; the next poll will retry.
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [
    durationInFrames,
    loadModuleUrl,
    refreshHistory,
    setActiveComponentId,
  ]);

  useEffect(() => {
    setInstances((current) =>
      current.map((instance) => {
        const startFrame = clamp(
          instance.startFrame,
          0,
          Math.max(0, durationInFrames - 1),
        );
        return {
          ...instance,
          startFrame,
          durationInFrames: clamp(
            instance.durationInFrames,
            3,
            Math.max(3, durationInFrames - startFrame),
          ),
        };
      }),
    );
    setCurrentFrame((frame) =>
      clamp(frame, 0, Math.max(0, durationInFrames - 1)),
    );
  }, [durationInFrames]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const updateFrame = (event: { detail: { frame: number } }) => {
      setCurrentFrame(event.detail.frame);
    };
    player.addEventListener("frameupdate", updateFrame);
    return () => player.removeEventListener("frameupdate", updateFrame);
  }, [motionModule]);

  const previewInputProps = useMemo<StudioPreviewProps>(
    () => ({
      videoUrl,
      sourceIncludesVideo,
      definitions,
      instances,
    }),
    [definitions, instances, sourceIncludesVideo, videoUrl],
  );

  const workspaceSnapshot = useMemo<ProjectSnapshot>(
    () => ({
      version: 1,
      name: projectName.trim() || "未命名项目",
      activeComponentId,
      componentName,
      sourceIncludesVideo,
      videoName,
      videoUrl: videoUrl ? videoUrl.split("?")[0] : "",
      videoDuration,
      instances,
      currentFrame,
      theme,
      timelineHeight,
    }),
    [
      activeComponentId,
      componentName,
      currentFrame,
      instances,
      projectName,
      sourceIncludesVideo,
      theme,
      timelineHeight,
      videoDuration,
      videoName,
      videoUrl,
    ],
  );

  useEffect(() => {
    if (!workspaceReadyRef.current || !motionModule) return;
    setDraftStatus("saving");
    const timer = window.setTimeout(async () => {
      if (!workspaceReadyRef.current) return;
      try {
        const response = await fetch("/api/workspace-draft", {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify(workspaceSnapshot),
        });
        if (!response.ok) throw new Error("自动草稿保存失败");
        setDraftStatus("saved");
      } catch {
        setDraftStatus("error");
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [motionModule, workspaceSnapshot]);

  const saveProject = async (saveAsNew = false) => {
    const name = projectName.trim();
    if (!name) {
      setNotice({tone: "error", text: "请先填写项目名称。"});
      return;
    }
    setSavingProject(true);
    setNotice({tone: "info", text: "正在保存本地项目…"});
    try {
      const response = await fetch("/api/save-project", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          id: saveAsNew ? undefined : activeProjectId || undefined,
          name,
          snapshot: {...workspaceSnapshot, name},
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "项目保存失败");
      setProjects(data.projects ?? []);
      setActiveProjectId(data.project.id);
      setProjectName(data.project.name);
      setDraftStatus("saved");
      setNotice({
        tone: "ok",
        text: saveAsNew ? `已另存为 ${data.project.name}` : `已保存 ${data.project.name}`,
      });
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "项目保存失败",
      });
    } finally {
      setSavingProject(false);
    }
  };

  const openProject = async (project: ProjectHistoryItem) => {
    workspaceReadyRef.current = false;
    setDraftStatus("loading");
    setNotice({tone: "info", text: `正在打开 ${project.name}…`});
    try {
      const response = await fetch("/api/open-project", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({id: project.id}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "项目打开失败");
      const snapshot = data.snapshot as ProjectSnapshot;
      const restoredDuration =
        Number(snapshot.videoDuration) > 0
          ? Number(snapshot.videoDuration)
          : 6;
      const restoredVideoUrl = snapshot.videoUrl
        ? `${snapshot.videoUrl.split("?")[0]}?t=${Date.now()}`
        : "";
      setActiveProjectId(project.id);
      setProjectName(snapshot.name || project.name);
      setActiveComponentId(data.activeComponentId ?? "");
      setVideoName(snapshot.videoName ?? "尚未导入视频");
      setVideoUrl(restoredVideoUrl);
      setVideoDuration(restoredDuration);
      setTheme(snapshot.theme === "light" ? "light" : "dark");
      setTimelineHeight(
        Number(snapshot.timelineHeight) >= 180
          ? Number(snapshot.timelineHeight)
          : 230,
      );
      await loadModuleUrl(data.moduleUrl, {
        sourceIncludesVideo: Boolean(
          data.sourceIncludesVideo ?? snapshot.sourceIncludesVideo,
        ),
        componentName: snapshot.componentName ?? project.componentName,
        totalFrames: Math.round(restoredDuration * 30),
        restoredInstances: snapshot.instances ?? [],
        restoredFrame: snapshot.currentFrame ?? 0,
      });
      const restoredFrame = Math.max(0, Number(snapshot.currentFrame) || 0);
      window.requestAnimationFrame(() =>
        playerRef.current?.seekTo(restoredFrame),
      );
      workspaceReadyRef.current = true;
      setDraftStatus("saved");
      setNotice({tone: "ok", text: `已打开项目 ${snapshot.name}。`});
    } catch (error) {
      workspaceReadyRef.current = true;
      setDraftStatus("error");
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "项目打开失败",
      });
    }
  };

  const updateInstance = useCallback(
    (
      instanceId: string,
      updater: (instance: MotionInstance) => MotionInstance,
    ) => {
      setInstances((current) =>
        current.map((instance) =>
          instance.id === instanceId ? updater(instance) : instance,
        ),
      );
    },
    [],
  );

  const addInstance = (componentId: string) => {
    const definition = definitionMap.get(componentId);
    if (!definition) return;
    const instance = createInstance(
      definition,
      currentFrame,
      durationInFrames,
    );
    commitInstances((current) => [...current, instance]);
    selectOnlyInstance(instance.id);
    setNotice({ tone: "ok", text: `已添加 ${definition.name} 到时间轴。` });
  };

  /* ---- SRT 字幕解析与一键铺卡 ---- */
  const parseSrt = (raw: string) => {
    const timeCode = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;
    const toSeconds = (h: string, m: string, s: string, ms: string) =>
      Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;
    const lines: Array<{ start: number; end: number; text: string }> = [];
    for (const block of raw.replace(/\r/g, "").split(/\n{2,}/)) {
      const rows = block.split("\n").filter(Boolean);
      const match = rows.find((row) => timeCode.test(row))?.match(timeCode);
      if (!match) continue;
      const text = rows
        .filter((row) => row !== rows[0] || timeCode.test(row))
        .slice(1)
        .join(" ")
        .replace(/<[^>]+>/g, "")
        .replace(/\{[^}]+\}/g, "")
        .trim();
      if (!text) continue;
      lines.push({
        start: toSeconds(match[1], match[2], match[3], match[4]),
        end: toSeconds(match[5], match[6], match[7], match[8]),
        text,
      });
    }
    return lines;
  };

  const importSrt = async (file: File) => {
    const lines = parseSrt(await file.text());
    if (lines.length === 0) {
      setNotice({ tone: "error", text: "没有解析到有效字幕，请确认是 SRT 格式。" });
      return;
    }
    const captionDefinition = definitionMap.get("KanvisCaptionBar");
    const pillDefinition = definitionMap.get("KanvisPunchPill");
    const next: MotionInstance[] = [];
    const totalSeconds = Math.max(
      videoUrl ? videoDuration : 0,
      lines[lines.length - 1].end + 1.5,
    );
    if (captionDefinition) {
      next.push({
        ...createInstance(captionDefinition, 0, Math.round(totalSeconds * fps)),
        durationInFrames: Math.round(totalSeconds * fps),
        position: { x: 180, y: 820, scale: 1 },
        props: {
          ...defaultsFromDefinition(captionDefinition),
          lines: lines.map((line) => ({
            t: line.start,
            text: line.text,
            sub: "",
          })),
        },
      });
    }
    // 关键句启发式：最长 / 含数字 / 含问号的句子铺金句药丸（最多 3 张）
    const scored = lines
      .map((line, index) => ({
        line,
        index,
        score:
          line.text.length * 0.5 +
          (/\d/.test(line.text) ? 14 : 0) +
          (/[？?]/.test(line.text) ? 12 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(3, Math.max(1, Math.floor(lines.length / 8))))
      .sort((a, b) => a.index - b.index);
    let pillSlot = 0;
    for (const pick of scored) {
      if (!pillDefinition) break;
      const startFrame = Math.round(pick.line.start * fps);
      const duration = Math.max(
        3,
        Math.round(Math.min(6, pick.line.end - pick.line.start + 1.6) * fps),
      );
      next.push({
        ...createInstance(pillDefinition, startFrame, Math.round(totalSeconds * fps), {
          durationInFrames: duration,
        }),
        position: { x: 370, y: pillSlot % 2 === 0 ? 430 : 620, scale: 1 },
        props: {
          ...defaultsFromDefinition(pillDefinition),
          title: pick.line.text.slice(0, 24),
        },
      });
      pillSlot += 1;
    }
    commitInstances(next);
    setSrtSummary(
      `已解析 ${lines.length} 句字幕：生成常驻字幕层 + ${pillSlot} 张金句卡。可在体检浮窗查看建议。`,
    );
    setNotice({
      tone: "ok",
      text: `已按字幕铺卡：${lines.length} 句 → 字幕层 + ${pillSlot} 张金句卡（可撤销）。`,
    });
  };

  /* ---- 演示编排 ---- */
  const loadDemo = () => {
    let targetFrames = durationInFrames;
    if (!videoUrl) {
      setVideoName("AI代码可视化剪辑工作台_数字人演示.mp4");
      setVideoUrl(`/assets/demo_v3.mp4?t=${Date.now()}`);
      setVideoDuration(116);
      setSourceIncludesVideo(false);
      targetFrames = 116 * fps;
    }
    const demo = buildDemoInstances(
      definitionMap,
      targetFrames,
      fps,
      isProEdition,
    );
    if (demo.length === 0) {
      setNotice({ tone: "error", text: "当前组件清单为空，无法载入演示编排。" });
      return;
    }
    commitInstances(demo);
    selectOnlyInstance((demo[1] ?? demo[0]).id);
    setNotice({ tone: "ok", text: "已载入 KANVIS 演示编排（可撤销）。" });
  };

  const runAiAutoEditDemo = () => {
    if (aiDemoStatus) return;
    let targetFrames = durationInFrames;
    if (!videoUrl) {
      setVideoName("AI代码可视化剪辑工作台_数字人演示.mp4");
      setVideoUrl(`/assets/demo_v3.mp4?t=${Date.now()}`);
      setVideoDuration(116);
      setSourceIncludesVideo(false);
      targetFrames = 116 * fps;
    }
    const proIds = [
      "KanvisTextBehind",
      "KanvisSpatialCam",
      "KanvisPunchZoom",
      "KanvisFlip3D",
      "KanvisStampSlam",
      "LiquidGlass",
      "KanvisScreenZoom",
      "KanvisFlowPath",
      "KanvisChapterBar",
      "KanvisRankBars",
      "KanvisTerminal3D",
      "KanvisEndLockup",
    ];
    const ossIds = [
      "LiquidGlass",
      "RadialTicks",
      "FlipCounter",
      "CompareSplit",
      "MetricFocus",
      "LineTrend",
      "BarChart",
      "StatGrid",
    ];
    const targetIds = isProEdition ? proIds : ossIds;
    const total = Math.max(fps * 12, targetFrames);
    const clips: Array<{ instance: MotionInstance; label: string }> = [];
    targetIds.forEach((cid, idx) => {
      const def = definitionMap.get(cid);
      if (!def) return;
      const start = Math.min(total - 3, idx * Math.round(fps * 4.5));
      const flankX = idx % 2 === 0 ? 70 : 1200;
      const flankY = 140 + (idx % 2) * 30;
      const pos = cid === "KanvisTextBehind" ? { x: 160, y: 40, scale: 1 } : { x: flankX, y: flankY, scale: 0.85 };
      clips.push({
        label: def.name.replace(/^🔒\s*/, ""),
        instance: {
          ...createInstance(def, start, total, {
            durationInFrames: Math.min(Math.round(fps * 4.5), Math.max(3, total - start)),
          }),
          position: pos,
        },
      });
    });
    if (clips.length === 0) return;

    commitInstances([]);
    let step = 0;
    setAiDemoStatus(`✨ AI 正在解析口播语义与 7 大类镜头库 (0/${clips.length})...`);
    const timer = window.setInterval(() => {
      if (step >= clips.length) {
        window.clearInterval(timer);
        setAiDemoStatus("");
        const first = clips[0].instance;
        selectOnlyInstance(first.id);
        setCurrentFrame(24);
        playerRef.current?.seekTo(24);
        setNotice({ tone: "ok", text: `✨ AI 已自动铺入 ${clips.length} 条可编辑动效轨（任意点击即可拖动/改字/换色）` });
        return;
      }
      const currentClip = clips[step];
      const builtSoFar = clips.slice(0, step + 1).map((c) => c.instance);
      setInstances(builtSoFar);
      selectOnlyInstance(currentClip.instance.id);
      const previewAt = Math.min(total - 1, currentClip.instance.startFrame + 24);
      setCurrentFrame(previewAt);
      playerRef.current?.seekTo(previewAt);
      setAiDemoStatus(`✨ AI 自动建轨中：已匹配「${currentClip.label}」(${step + 1}/${clips.length})`);
      step += 1;
    }, 320);
  };

  /* ---- 全局强调色（批量重着色） ---- */
  const applyAccentColor = (color: string) => {
    let changed = 0;
    commitInstances((current) =>
      current.map((instance) => {
        const definition = definitionMap.get(instance.componentId);
        if (!definition?.propsSchema?.accentColor) return instance;
        if (instance.props.accentColor === color) return instance;
        changed += 1;
        return {
          ...instance,
          props: { ...instance.props, accentColor: color },
        };
      }),
    );
    setNotice({
      tone: changed > 0 ? "ok" : "info",
      text: changed > 0 ? `已把 ${changed} 个组件的强调色换成 ${color}（可撤销）。` : "没有可重着色的组件。",
    });
  };

  /* ---- 多选对齐 / 分布 ---- */
  const alignSelected = (mode: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom") => {
    if (selectedInstanceIds.length < 2) return;
    const members = instances
      .filter((instance) => selectedInstanceIds.includes(instance.id))
      .flatMap((instance) => {
        const definition = definitionMap.get(instance.componentId);
        if (!definition) return [];
        return [
          {
            instance,
            left: instance.position.x + definition.bounds.x * instance.position.scale,
            top: instance.position.y + definition.bounds.y * instance.position.scale,
            width: definition.bounds.width * instance.position.scale,
            height: definition.bounds.height * instance.position.scale,
          },
        ];
      });
    if (members.length < 2) return;
    const minX = Math.min(...members.map((m) => m.left));
    const maxX = Math.max(...members.map((m) => m.left + m.width));
    const minY = Math.min(...members.map((m) => m.top));
    const maxY = Math.max(...members.map((m) => m.top + m.height));
    commitInstances((current) =>
      current.map((instance) => {
        const member = members.find((m) => m.instance.id === instance.id);
        if (!member) return instance;
        if (mode === "left") {
          return { ...instance, position: { ...instance.position, x: instance.position.x + (minX - member.left) } };
        }
        if (mode === "right") {
          return { ...instance, position: { ...instance.position, x: instance.position.x + (maxX - (member.left + member.width)) } };
        }
        if (mode === "hcenter") {
          return { ...instance, position: { ...instance.position, x: instance.position.x + ((minX + maxX) / 2 - (member.left + member.width / 2)) } };
        }
        if (mode === "top") {
          return { ...instance, position: { ...instance.position, y: instance.position.y + (minY - member.top) } };
        }
        if (mode === "bottom") {
          return { ...instance, position: { ...instance.position, y: instance.position.y + (maxY - (member.top + member.height)) } };
        }
        return { ...instance, position: { ...instance.position, y: instance.position.y + ((minY + maxY) / 2 - (member.top + member.height / 2)) } };
      }),
    );
    setNotice({ tone: "ok", text: "已对齐选中组件（可撤销）。" });
  };

  /* ---- 编排体检 ---- */
  const PLACEHOLDER_TEXTS = new Set([
    "关键节点一",
    "关键节点二",
    "关键节点三",
    "MOTION COMPONENT",
    "核心指标",
    "核心数值",
    "方案对比",
    "章节标题",
    "本期看点",
    "数据来源：官方报告",
    "未命名项目",
  ]);
  const lintIssues = useMemo(() => {
    const issues: Array<{
      key: string;
      severity: "error" | "warn";
      text: string;
      detail: string;
      instanceId?: string;
      rule: string;
    }> = [];
    const sorted = [...instances].sort((a, b) => a.startFrame - b.startFrame);
    for (const instance of sorted) {
      const definition = definitionMap.get(instance.componentId);
      const seconds = instance.durationInFrames / fps;
      if (
        instance.startFrame + instance.durationInFrames > durationInFrames + 1
      ) {
        issues.push({
          key: `overflow-${instance.id}`,
          severity: "error",
          rule: "时间越界",
          text: `${definition?.name ?? instance.componentId} 超出视频结尾`,
          detail: `在 ${formatTime(instance.startFrame / fps)} 出现，结束 ${(instance.startFrame + instance.durationInFrames) / fps > timelineSeconds ? "晚于" : "等于"}总时长`,
          instanceId: instance.id,
        });
      }
      if (seconds < 0.5) {
        issues.push({
          key: `flash-${instance.id}`,
          severity: "warn",
          rule: "快闪",
          text: `${definition?.name ?? instance.componentId} 只出现 ${seconds.toFixed(2)} 秒`,
          detail: "低于 0.5 秒的卡片观众几乎读不到内容",
          instanceId: instance.id,
        });
      }
      if (definition) {
        const placeholderProp = Object.entries(instance.props).find(
          ([key, value]) =>
            typeof value === "string" &&
            PLACEHOLDER_TEXTS.has(value) &&
            key !== "componentType",
        );
        if (placeholderProp) {
          issues.push({
            key: `placeholder-${instance.id}`,
            severity: "warn",
            rule: "占位文案",
            text: `${definition?.name ?? instance.componentId} 还有占位文案「${placeholderProp[1]}」`,
            detail: "发布前记得换成真实内容",
            instanceId: instance.id,
          });
        }
      }
    }
    for (let index = 1; index < sorted.length; index += 1) {
      const gapStart = sorted[index - 1].startFrame + sorted[index - 1].durationInFrames;
      const gap = sorted[index].startFrame - gapStart;
      if (gap > fps * 3) {
        issues.push({
          key: `gap-${index}`,
          severity: "warn",
          rule: "长空档",
          text: `${formatTime(gapStart / fps)} 之后有 ${(gap / fps).toFixed(1)} 秒没有任何动效`,
          detail: "开场之后的长空白会让画面失去节奏",
        });
      }
      if (sorted[index].startFrame === sorted[index - 1].startFrame) {
        issues.push({
          key: `stack-${index}`,
          severity: "warn",
          rule: "同刻叠卡",
          text: "两张卡片在同一时刻进入",
          detail: "如果不是刻意叠层，建议错开 0.2 秒以上",
        });
      }
    }
    return issues.filter(
      (issue) => !lintIgnored.includes(issue.key),
    );
  }, [definitionMap, durationInFrames, fps, instances, lintIgnored, timelineSeconds]);
  const lintErrorCount = lintIssues.filter((issue) => issue.severity === "error").length;
  const ignoreLintIssue = (key: string) => setLintIgnored((current) => [...current, key]);

  const importVideo = async (file: File) => {
    setNotice({ tone: "info", text: "正在复制视频到本地工作区…" });
    const metadataUrl = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = metadataUrl;
    await new Promise<void>((resolve, reject) => {
      probe.onloadedmetadata = () => resolve();
      probe.onerror = () => reject(new Error("浏览器无法读取该视频"));
    });
    const duration = Number.isFinite(probe.duration) ? probe.duration : 6;
    URL.revokeObjectURL(metadataUrl);
    const response = await fetch("/api/upload-video", {
      method: "POST",
      headers: {
        "X-File-Name": encodeURIComponent(file.name),
        "X-Video-Duration": String(duration),
      },
      body: file,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "视频导入失败");
    setVideoUrl(data.videoUrl);
    setVideoName(file.name);
    setVideoDuration(duration);
    setNotice({
      tone: "ok",
      text: `已导入 ${file.name}，时长 ${duration.toFixed(2)} 秒，原声音量 100%。`,
    });
  };

  const importComponent = async (file: File) => {
    const code = await file.text();
    setNotice({ tone: "info", text: "正在进行安全校验并编译组件清单…" });
    const response = await fetch("/api/import-component", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, code }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "组件导入失败");
    setActiveComponentId(data.activeComponentId ?? "");
    await loadModuleUrl(data.moduleUrl, {
      sourceIncludesVideo: Boolean(data.sourceIncludesVideo),
      componentName: file.name,
      totalFrames: durationInFrames,
    });
    await refreshHistory();
    setNotice({
      tone: "ok",
      text: `已加载 ${file.name}，识别到组件清单和预设时间轴。`,
    });
  };

  const activateHistoryItem = async (item: ComponentHistoryItem) => {
    const response = await fetch("/api/activate-component", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "历史组件加载失败");
    setActiveComponentId(item.id);
    await loadModuleUrl(data.moduleUrl, {
      sourceIncludesVideo: Boolean(data.sourceIncludesVideo),
      componentName: item.name,
      totalFrames: durationInFrames,
    });
    setNotice({ tone: "ok", text: `已从历史记录加载 ${item.name}。` });
  };

  const renderVideo = async () => {
    setRendering(true);
    setRenderProgress(null);
    setRenderResult(null);
    setNotice({
      tone: "info",
      text: "正在本机渲染多组件时间轴，首次渲染会准备 Chromium…",
    });
    try {
      const response = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoSrc: videoUrl,
          sourceIncludesVideo,
          exportMode,
          instances,
          timelineDurationInFrames: durationInFrames,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "渲染失败");
      const jobId = String(data.jobId ?? "");
      if (!jobId) throw new Error("本地服务没有返回渲染任务编号");

      while (true) {
        const statusResponse = await fetch(
          `/api/render-status?jobId=${encodeURIComponent(jobId)}`,
          { cache: "no-store" },
        );
        const statusData = await statusResponse.json();
        if (!statusResponse.ok) {
          throw new Error(statusData.error ?? "读取渲染进度失败");
        }
        const nextProgress: RenderProgressState = {
          jobId,
          status: statusData.status,
          stage: statusData.stage ?? "正在渲染",
          progress: clamp(Number(statusData.progress) || 0, 0, 1),
          renderedFrames: Math.max(0, Number(statusData.renderedFrames) || 0),
          encodedFrames: Math.max(0, Number(statusData.encodedFrames) || 0),
          totalFrames: Math.max(1, Number(statusData.totalFrames) || 1),
          estimatedRemainingMs:
            Number.isFinite(Number(statusData.estimatedRemainingMs)) &&
            Number(statusData.estimatedRemainingMs) > 0
              ? Number(statusData.estimatedRemainingMs)
              : null,
        };
        setRenderProgress(nextProgress);

        if (nextProgress.status === "completed") {
          if (!statusData.result) {
            throw new Error("渲染完成，但本地服务没有返回输出文件");
          }
          setRenderResult(statusData.result);
          setNotice({
            tone: "ok",
            text: `渲染完成：${statusData.result.fileName}`,
          });
          break;
        }
        if (nextProgress.status === "failed") {
          throw new Error(statusData.error ?? "本机渲染失败");
        }
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "渲染失败",
      });
    } finally {
      setRendering(false);
    }
  };

  const seekFromPointer = (
    event: React.MouseEvent<HTMLElement>,
    element: HTMLElement,
  ) => {
    const bounds = element.getBoundingClientRect();
    const ratio = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const frame = clamp(
      Math.round(ratio * (durationInFrames - 1)),
      0,
      durationInFrames - 1,
    );
    playerRef.current?.seekTo(frame);
    setCurrentFrame(frame);
  };

  const timelineDragState = useRef<{
    mode: "move" | "left" | "right";
    instanceId: string;
    pointerX: number;
    startFrame: number;
    durationInFrames: number;
    width: number;
    members: Array<{
      id: string;
      startFrame: number;
      durationInFrames: number;
    }>;
    minStartFrame: number;
    maxEndFrame: number;
    moved: boolean;
  } | null>(null);

  const beginTimelineDrag = (
    event: React.PointerEvent,
    instance: MotionInstance,
    mode: "move" | "left" | "right",
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const keepGroup =
      mode === "move" &&
      selectedInstanceIds.length > 1 &&
      selectedInstanceIdSet.has(instance.id);
    const memberIds = keepGroup ? selectedInstanceIds : [instance.id];
    if (keepGroup) {
      setSelectedInstanceId(instance.id);
    } else {
      selectOnlyInstance(instance.id);
    }
    const memberIdSet = new Set(memberIds);
    const members = instances
      .filter((candidate) => memberIdSet.has(candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        startFrame: candidate.startFrame,
        durationInFrames: candidate.durationInFrames,
      }));
    const width =
      event.currentTarget.closest(".track-body")?.clientWidth ?? 1;
    timelineDragState.current = {
      mode,
      instanceId: instance.id,
      pointerX: event.clientX,
      startFrame: instance.startFrame,
      durationInFrames: instance.durationInFrames,
      width,
      members,
      minStartFrame: Math.min(...members.map((member) => member.startFrame)),
      maxEndFrame: Math.max(
        ...members.map(
          (member) => member.startFrame + member.durationInFrames,
        ),
      ),
      moved: false,
    };
  };

  useEffect(() => {
    const moveTimeline = (event: PointerEvent) => {
      const state = timelineDragState.current;
      if (!state) return;
      event.preventDefault();
      const deltaFrames = Math.round(
        ((event.clientX - state.pointerX) / state.width) * durationInFrames,
      );
      if (Math.abs(event.clientX - state.pointerX) > 2) {
        state.moved = true;
      }
      const minFrames = Math.max(3, Math.round(fps * 0.1));
      if (state.mode === "move") {
        const safeDeltaFrames = clamp(
          deltaFrames,
          -state.minStartFrame,
          durationInFrames - state.maxEndFrame,
        );
        const memberMap = new Map<
          string,
          {
            id: string;
            startFrame: number;
            durationInFrames: number;
          }
        >(
          state.members.map((member) => [member.id, member]),
        );
        setInstances((current) =>
          current.map((instance) => {
            const member = memberMap.get(instance.id);
            return member
              ? {
                  ...instance,
                  startFrame: member.startFrame + safeDeltaFrames,
                }
              : instance;
          }),
        );
        return;
      }
      updateInstance(state.instanceId, (instance) => {
        if (state.mode === "left") {
          const right = state.startFrame + state.durationInFrames;
          const startFrame = clamp(
            state.startFrame + deltaFrames,
            0,
            right - minFrames,
          );
          return {
            ...instance,
            startFrame,
            durationInFrames: right - startFrame,
          };
        }
        return {
          ...instance,
          durationInFrames: clamp(
            state.durationInFrames + deltaFrames,
            minFrames,
            durationInFrames - state.startFrame,
          ),
        };
      });
    };
    const finishTimeline = () => {
      const state = timelineDragState.current;
      if (state && state.members.length > 1 && !state.moved) {
        selectOnlyInstance(state.instanceId);
      }
      timelineDragState.current = null;
    };
    window.addEventListener("pointermove", moveTimeline, { passive: false });
    window.addEventListener("pointerup", finishTimeline);
    window.addEventListener("pointercancel", finishTimeline);
    return () => {
      window.removeEventListener("pointermove", moveTimeline);
      window.removeEventListener("pointerup", finishTimeline);
      window.removeEventListener("pointercancel", finishTimeline);
    };
  }, [durationInFrames, fps, selectOnlyInstance, updateInstance]);

  const timelineResizeState = useRef<{
    pointerY: number;
    height: number;
  } | null>(null);

  const beginTimelineResize = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    timelineResizeState.current = {
      pointerY: event.clientY,
      height: timelineHeight,
    };
  };

  useEffect(() => {
    const resizeTimeline = (event: PointerEvent) => {
      const state = timelineResizeState.current;
      if (!state) return;
      event.preventDefault();
      setTimelineHeight(
        clamp(
          state.height + state.pointerY - event.clientY,
          180,
          Math.max(260, window.innerHeight - 210),
        ),
      );
    };
    const finishTimelineResize = () => {
      timelineResizeState.current = null;
    };
    window.addEventListener("pointermove", resizeTimeline, { passive: false });
    window.addEventListener("pointerup", finishTimelineResize);
    window.addEventListener("pointercancel", finishTimelineResize);
    return () => {
      window.removeEventListener("pointermove", resizeTimeline);
      window.removeEventListener("pointerup", finishTimelineResize);
      window.removeEventListener("pointercancel", finishTimelineResize);
    };
  }, []);

  const timelineMarqueeState = useRef<{
    startX: number;
    startY: number;
    containerLeft: number;
    containerTop: number;
    containerWidth: number;
    containerHeight: number;
    candidates: Array<{
      id: string;
      left: number;
      top: number;
      right: number;
      bottom: number;
    }>;
  } | null>(null);

  const beginTimelineMarquee = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest(".clip, button")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const startX = clamp(event.clientX - bounds.left, 0, bounds.width);
    const startY = clamp(event.clientY - bounds.top, 0, bounds.height);
    const clips = event.currentTarget.querySelectorAll<HTMLElement>(
      ".clip[data-instance-id]",
    );
    const candidates = Array.from(clips as NodeListOf<HTMLElement>).map(
      (clip: HTMLElement) => {
      const clipBounds = clip.getBoundingClientRect();
      return {
        id: clip.dataset.instanceId ?? "",
        left: clipBounds.left,
        top: clipBounds.top,
        right: clipBounds.right,
        bottom: clipBounds.bottom,
      };
      },
    );
    event.preventDefault();
    setContextMenu(null);
    selectOnlyInstance("");
    timelineMarqueeState.current = {
      startX,
      startY,
      containerLeft: bounds.left,
      containerTop: bounds.top,
      containerWidth: bounds.width,
      containerHeight: bounds.height,
      candidates,
    };
    setTimelineMarquee({
      left: (startX / bounds.width) * 100,
      top: (startY / bounds.height) * 100,
      width: 0,
      height: 0,
    });
  };

  useEffect(() => {
    const moveTimelineMarquee = (event: PointerEvent) => {
      const state = timelineMarqueeState.current;
      if (!state) return;
      event.preventDefault();
      const currentX = clamp(
        event.clientX - state.containerLeft,
        0,
        state.containerWidth,
      );
      const currentY = clamp(
        event.clientY - state.containerTop,
        0,
        state.containerHeight,
      );
      setTimelineMarquee({
        left:
          (Math.min(state.startX, currentX) / state.containerWidth) * 100,
        top:
          (Math.min(state.startY, currentY) / state.containerHeight) * 100,
        width:
          (Math.abs(currentX - state.startX) / state.containerWidth) * 100,
        height:
          (Math.abs(currentY - state.startY) / state.containerHeight) * 100,
      });
    };
    const finishTimelineMarquee = (event: PointerEvent) => {
      const state = timelineMarqueeState.current;
      if (!state) return;
      const currentX = clamp(
        event.clientX - state.containerLeft,
        0,
        state.containerWidth,
      );
      const currentY = clamp(
        event.clientY - state.containerTop,
        0,
        state.containerHeight,
      );
      const left =
        state.containerLeft + Math.min(state.startX, currentX);
      const top = state.containerTop + Math.min(state.startY, currentY);
      const right =
        state.containerLeft + Math.max(state.startX, currentX);
      const bottom =
        state.containerTop + Math.max(state.startY, currentY);
      const selectedIds = state.candidates
        .filter(
          (candidate) =>
            candidate.id &&
            candidate.right >= left &&
            candidate.left <= right &&
            candidate.bottom >= top &&
            candidate.top <= bottom,
        )
        .map((candidate) => candidate.id);
      setSelectedInstanceIds(selectedIds);
      setSelectedInstanceId(selectedIds.at(-1) ?? "");
      timelineMarqueeState.current = null;
      setTimelineMarquee(null);
    };
    const cancelTimelineMarquee = () => {
      timelineMarqueeState.current = null;
      setTimelineMarquee(null);
    };
    window.addEventListener("pointermove", moveTimelineMarquee, {
      passive: false,
    });
    window.addEventListener("pointerup", finishTimelineMarquee);
    window.addEventListener("pointercancel", cancelTimelineMarquee);
    return () => {
      window.removeEventListener("pointermove", moveTimelineMarquee);
      window.removeEventListener("pointerup", finishTimelineMarquee);
      window.removeEventListener("pointercancel", cancelTimelineMarquee);
    };
  }, []);

  const canvasDragState = useRef<{
    mode: "move" | "scale";
    instanceId: string;
    memberIds: string[];
    pointerX: number;
    pointerY: number;
    positions: Record<string, { x: number; y: number }>;
    scale: number;
    playerWidth: number;
    playerHeight: number;
    moved: boolean;
  } | null>(null);

  const beginCanvasTransform = (
    event: React.PointerEvent<HTMLElement>,
    mode: "move" | "scale",
    instance: MotionInstance,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const player = event.currentTarget.closest(".player-wrap");
    const bounds = player?.getBoundingClientRect();
    if (!bounds) return;
    const keepGroup =
      mode === "move" &&
      selectedInstanceIds.length > 1 &&
      selectedInstanceIdSet.has(instance.id);
    const memberIds = keepGroup ? selectedInstanceIds : [instance.id];
    if (keepGroup) {
      setSelectedInstanceId(instance.id);
    } else {
      selectOnlyInstance(instance.id);
    }
    const memberIdSet = new Set(memberIds);
    const positions = Object.fromEntries(
      instances
        .filter((candidate) => memberIdSet.has(candidate.id))
        .map((candidate) => [
          candidate.id,
          {
            x: candidate.position.x,
            y: candidate.position.y,
          },
        ]),
    );
    canvasDragState.current = {
      mode,
      instanceId: instance.id,
      memberIds,
      pointerX: event.clientX,
      pointerY: event.clientY,
      positions,
      scale: instance.position.scale,
      playerWidth: bounds.width,
      playerHeight: bounds.height,
      moved: false,
    };
  };

  useEffect(() => {
    const moveCanvasTransform = (event: PointerEvent) => {
      const state = canvasDragState.current;
      if (!state) return;
      event.preventDefault();
      const deltaX = event.clientX - state.pointerX;
      const deltaY = event.clientY - state.pointerY;
      if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
        state.moved = true;
      }
      if (state.mode === "move") {
        const designDeltaX = (deltaX / state.playerWidth) * 1920;
        const designDeltaY = (deltaY / state.playerHeight) * 1080;
        // 中心 / 边缘吸附：主实例 bounds 接近画布中心或边缘时整体校正
        let dx = designDeltaX;
        let dy = designDeltaY;
        const primary = instancesRef.current.find(
          (candidate) => candidate.id === state.instanceId,
        );
        const primaryDef = primary
          ? definitionMapRef.current.get(primary.componentId)
          : undefined;
        let snapV = false;
        let snapH = false;
        if (primary && primaryDef) {
          const width = primaryDef.bounds.width * primary.position.scale;
          const height = primaryDef.bounds.height * primary.position.scale;
          const left =
            primary.position.x +
            primaryDef.bounds.x * primary.position.scale +
            dx;
          const top =
            primary.position.y +
            primaryDef.bounds.y * primary.position.scale +
            dy;
          const threshold = 22;
          const xCorrections = [0 - left, 960 - (left + width / 2), 1920 - (left + width)];
          const yCorrections = [0 - top, 540 - (top + height / 2), 1080 - (top + height)];
          const bestX = xCorrections.reduce((a, b) =>
            Math.abs(b) < Math.abs(a) ? b : a,
          );
          const bestY = yCorrections.reduce((a, b) =>
            Math.abs(b) < Math.abs(a) ? b : a,
          );
          if (Math.abs(bestX) < threshold) {
            dx += bestX;
            snapV = true;
          }
          if (Math.abs(bestY) < threshold) {
            dy += bestY;
            snapH = true;
          }
        }
        setSnapLines((current) =>
          current.v === snapV && current.h === snapH
            ? current
            : { v: snapV, h: snapH },
        );
        setInstances((current) =>
          current.map((instance) => {
            const start = state.positions[instance.id];
            if (!start) return instance;
            return {
              ...instance,
              position: {
                ...instance.position,
                x: Math.round(start.x + dx),
                y: Math.round(start.y + dy),
              },
            };
          }),
        );
        return;
      }
      updateInstance(state.instanceId, (instance) => ({
        ...instance,
        position: {
          ...instance.position,
          scale: clamp(
            state.scale + (deltaX / state.playerWidth) * 2,
            0.1,
            3,
          ),
        },
      }));
    };
    const finishCanvasTransform = () => {
      const state = canvasDragState.current;
      setSnapLines({ v: false, h: false });
      if (
        state &&
        state.mode === "move" &&
        state.memberIds.length > 1 &&
        !state.moved
      ) {
        selectOnlyInstance(state.instanceId);
      }
      canvasDragState.current = null;
    };
    window.addEventListener("pointermove", moveCanvasTransform, {
      passive: false,
    });
    window.addEventListener("pointerup", finishCanvasTransform);
    window.addEventListener("pointercancel", finishCanvasTransform);
    return () => {
      window.removeEventListener("pointermove", moveCanvasTransform);
      window.removeEventListener("pointerup", finishCanvasTransform);
      window.removeEventListener("pointercancel", finishCanvasTransform);
    };
  }, [selectOnlyInstance, updateInstance]);

  const marqueeDragState = useRef<{
    startX: number;
    startY: number;
    playerLeft: number;
    playerTop: number;
    playerWidth: number;
    playerHeight: number;
    candidates: Array<{
      id: string;
      left: number;
      top: number;
      right: number;
      bottom: number;
    }>;
  } | null>(null);

  const beginMarqueeSelection = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (
      target.closest(
        ".canvas-selection, button, input, select, [role='slider']",
      )
    ) {
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const startX = clamp(event.clientX - bounds.left, 0, bounds.width);
    const startY = clamp(event.clientY - bounds.top, 0, bounds.height);
    const candidates = instances.flatMap((instance) => {
      const definition = definitionMap.get(instance.componentId);
      const isVisible =
        currentFrame >= instance.startFrame &&
        currentFrame < instance.startFrame + instance.durationInFrames;
      if (!definition || !isVisible) return [];
      const left =
        instance.position.x +
        definition.bounds.x * instance.position.scale;
      const top =
        instance.position.y +
        definition.bounds.y * instance.position.scale;
      return [
        {
          id: instance.id,
          left,
          top,
          right:
            left + definition.bounds.width * instance.position.scale,
          bottom:
            top + definition.bounds.height * instance.position.scale,
        },
      ];
    });
    event.preventDefault();
    setContextMenu(null);
    selectOnlyInstance("");
    marqueeDragState.current = {
      startX,
      startY,
      playerLeft: bounds.left,
      playerTop: bounds.top,
      playerWidth: bounds.width,
      playerHeight: bounds.height,
      candidates,
    };
    setMarquee({
      left: (startX / bounds.width) * 100,
      top: (startY / bounds.height) * 100,
      width: 0,
      height: 0,
    });
  };

  useEffect(() => {
    const moveMarquee = (event: PointerEvent) => {
      const state = marqueeDragState.current;
      if (!state) return;
      event.preventDefault();
      const currentX = clamp(
        event.clientX - state.playerLeft,
        0,
        state.playerWidth,
      );
      const currentY = clamp(
        event.clientY - state.playerTop,
        0,
        state.playerHeight,
      );
      const left = Math.min(state.startX, currentX);
      const top = Math.min(state.startY, currentY);
      setMarquee({
        left: (left / state.playerWidth) * 100,
        top: (top / state.playerHeight) * 100,
        width:
          (Math.abs(currentX - state.startX) / state.playerWidth) * 100,
        height:
          (Math.abs(currentY - state.startY) / state.playerHeight) * 100,
      });
    };
    const finishMarquee = (event: PointerEvent) => {
      const state = marqueeDragState.current;
      if (!state) return;
      const currentX = clamp(
        event.clientX - state.playerLeft,
        0,
        state.playerWidth,
      );
      const currentY = clamp(
        event.clientY - state.playerTop,
        0,
        state.playerHeight,
      );
      const left =
        (Math.min(state.startX, currentX) / state.playerWidth) * 1920;
      const top =
        (Math.min(state.startY, currentY) / state.playerHeight) * 1080;
      const right =
        (Math.max(state.startX, currentX) / state.playerWidth) * 1920;
      const bottom =
        (Math.max(state.startY, currentY) / state.playerHeight) * 1080;
      const selectedIds = state.candidates
        .filter(
          (candidate) =>
            candidate.right >= left &&
            candidate.left <= right &&
            candidate.bottom >= top &&
            candidate.top <= bottom,
        )
        .map((candidate) => candidate.id);
      setSelectedInstanceIds(selectedIds);
      setSelectedInstanceId(selectedIds.at(-1) ?? "");
      marqueeDragState.current = null;
      setMarquee(null);
    };
    const cancelMarquee = () => {
      marqueeDragState.current = null;
      setMarquee(null);
    };
    window.addEventListener("pointermove", moveMarquee, { passive: false });
    window.addEventListener("pointerup", finishMarquee);
    window.addEventListener("pointercancel", cancelMarquee);
    return () => {
      window.removeEventListener("pointermove", moveMarquee);
      window.removeEventListener("pointerup", finishMarquee);
      window.removeEventListener("pointercancel", cancelMarquee);
    };
  }, []);

  const showComponentMenu = (
    event: React.MouseEvent,
    source: "preview" | "timeline",
    instanceId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const keepGroup =
      selectedInstanceIds.length > 1 &&
      selectedInstanceIdSet.has(instanceId);
    const instanceIds = keepGroup ? selectedInstanceIds : [instanceId];
    if (keepGroup) {
      setSelectedInstanceId(instanceId);
    } else {
      selectOnlyInstance(instanceId);
    }
    setContextMenu({
      x: Math.min(event.clientX, window.innerWidth - 174),
      y: Math.min(event.clientY, window.innerHeight - 118),
      source,
      instanceIds,
    });
  };

  const duplicateInstances = (instanceIds: string[]) => {
    const idSet = new Set(instanceIds);
    const frameOffset = Math.max(1, Math.round(fps * 0.15));
    const duplicates = instances
      .filter((instance) => idSet.has(instance.id))
      .map((instance, index) => ({
        ...instance,
        id: createInstanceId(instance.componentId),
        startFrame: clamp(
          instance.startFrame + frameOffset,
          0,
          Math.max(0, durationInFrames - instance.durationInFrames),
        ),
        position: {
          ...instance.position,
          x: instance.position.x + 24 + index * 4,
          y: instance.position.y + 24 + index * 4,
        },
        props: { ...instance.props },
      }));
    if (duplicates.length === 0) return;
    commitInstances((current) => [...current, ...duplicates]);
    const duplicateIds = duplicates.map((instance) => instance.id);
    setSelectedInstanceIds(duplicateIds);
    setSelectedInstanceId(duplicateIds.at(-1) ?? "");
    setContextMenu(null);
    setNotice({
      tone: "ok",
      text: `已复制 ${duplicates.length} 个组件。`,
    });
  };

  const deleteInstances = (instanceIds: string[]) => {
    const idSet = new Set(instanceIds);
    commitInstances((current) =>
      current.filter((instance) => !idSet.has(instance.id)),
    );
    setSelectedInstanceIds((selectedIds) =>
      selectedIds.filter((id) => !idSet.has(id)),
    );
    setSelectedInstanceId((selected) =>
      idSet.has(selected) ? "" : selected,
    );
    setContextMenu(null);
  };

  /* ---- 全局快捷键 ---- */
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        const type = (target as HTMLInputElement).type;
        // 滑块 / 颜色 / 单选 / 多选 等纯控件里 Delete/Backspace 没有「删字」语义，放行删除选中特效
        const isPlainControl =
          tag === "INPUT" &&
          ["range", "color", "checkbox", "radio"].includes(type);
        // 文本 / 数字 / 下拉 / 可编辑区仍拦截，避免按 Delete 时误删正在编辑的文字
        const isEditableFocus =
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (tag === "INPUT" && !isPlainControl) ||
          target.isContentEditable;
        if (isEditableFocus) {
          return;
        }
      }
      const meta = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (meta && key === "d") {
        event.preventDefault();
        if (selectedInstanceIds.length > 0) duplicateInstances(selectedInstanceIds);
        return;
      }
      if (event.key === " ") {
        event.preventDefault();
        const player = playerRef.current;
        if (!player) return;
        if (player.isPlaying()) player.pause();
        else player.play();
        return;
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selectedInstanceIds.length > 0
      ) {
        event.preventDefault();
        deleteInstances(selectedInstanceIds);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step =
          (event.shiftKey ? 10 : 1) * (event.key === "ArrowLeft" ? -1 : 1);
        const next = clamp(currentFrame + step, 0, Math.max(0, durationInFrames - 1));
        playerRef.current?.seekTo(next);
        setCurrentFrame(next);
        return;
      }
      if (event.key === "Escape") {
        setContextMenu(null);
        setLintPanelOpen(false);
        selectOnlyInstance("");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const updateSelectedProp = (key: string, value: unknown) => {
    if (!selectedInstance) return;
    updateInstance(selectedInstance.id, (instance) => ({
      ...instance,
      props: { ...instance.props, [key]: value },
    }));
  };

  const renderPropControl = (
    key: string,
    schema: MotionPropSchema,
    value: unknown,
  ) => {
    const label = schema.label ?? key;
    if (schema.type === "boolean") {
      return (
        <label className="toggle-row" key={key}>
          <span>{label}</span>
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => updateSelectedProp(key, event.target.checked)}
          />
        </label>
      );
    }
    if (schema.type === "select") {
      const options = Array.isArray(schema.options) ? schema.options : [];
      return (
        <label key={key}>
          <span>{label}</span>
          <select
            value={String(value ?? "")}
            onChange={(event) => updateSelectedProp(key, event.target.value)}
          >
            {options.map((option) => {
              const optionValue =
                typeof option === "string" ? option : option.value;
              const optionLabel =
                typeof option === "string" ? option : option.label;
              return (
                <option value={optionValue} key={optionValue}>
                  {optionLabel}
                </option>
              );
            })}
          </select>
        </label>
      );
    }
    if (schema.type === "color") {
      return (
        <label key={key}>
          <span>{label}</span>
          <input
            type="color"
            value={String(value ?? schema.default ?? "#65dff7")}
            onChange={(event) => updateSelectedProp(key, event.target.value)}
          />
        </label>
      );
    }
    if (
      schema.type === "number" &&
      typeof schema.min === "number" &&
      typeof schema.max === "number"
    ) {
      const numericValue = Number(value ?? schema.default ?? schema.min);
      return (
        <label key={key}>
          <span>
            {label}
            <output>
              {numericValue.toFixed(schema.step && schema.step < 1 ? 2 : 0)}
            </output>
          </span>
          <input
            type="range"
            min={schema.min}
            max={schema.max}
            step={schema.step ?? 1}
            value={numericValue}
            onInput={(event) =>
              updateSelectedProp(
                key,
                Number((event.target as HTMLInputElement).value),
              )
            }
          />
        </label>
      );
    }
    return (
      <label key={key}>
        <span>{label}</span>
        <input
          type={schema.type === "number" ? "number" : "text"}
          value={String(value ?? "")}
          onChange={(event) =>
            updateSelectedProp(
              key,
              schema.type === "number"
                ? Number(event.target.value)
                : event.target.value,
            )
          }
        />
      </label>
    );
  };

  const visibleCanvasItems = useMemo(
    () =>
      instances.flatMap((instance, index) => {
        const definition = definitionMap.get(instance.componentId);
        const isVisible =
          currentFrame >= instance.startFrame &&
          currentFrame < instance.startFrame + instance.durationInFrames;
        return definition && isVisible
          ? [{ instance, definition, stackIndex: index }]
          : [];
      }),
    [currentFrame, definitionMap, instances],
  );

  return (
    <div className="app" data-theme={theme}>
      <header>
        <div className="brand">
          <span className="brand-mark">K</span>
          <div>
            <strong>KANVIS 动效工作台</strong>
            <small>KANVIS MOTION STUDIO · V3</small>
          </div>
        </div>
        <div className="local-badge">● 仅本机 127.0.0.1</div>
        <div className="header-actions">
          <span className={`draft-status ${draftStatus}`}>
            {draftStatus === "loading"
              ? "正在恢复"
              : draftStatus === "saving"
                ? "自动保存中"
                : draftStatus === "error"
                  ? "草稿未保存"
                  : "草稿已保存"}
          </span>
          <button
            className="secondary"
            onClick={() => setTemplateCenterOpen(true)}
            title="打开云端模板中心（口播 / 知识讲解 / 视觉创意 / 产品宣传）"
          >
            🎬 模板中心
          </button>
          <button
            className="secondary"
            onClick={() => setApiSettingsOpen(true)}
            title="配置 AI 接口与中转 Key"
          >
            ⚙️ API 设置
          </button>
          <a
            href="https://kanvis-chen.github.io/kanvis-site/#detail/001"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 12px",
              borderRadius: 10,
              background: "rgba(245, 158, 11, 0.14)",
              border: "1px solid rgba(251, 191, 36, 0.45)",
              color: "#fde68a",
              fontSize: 13,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
            title="查看 19 张商业精调卡与免配置成品包"
          >
            💎 成品库
          </a>
          <button
            className="secondary"
            onClick={runAiAutoEditDemo}
            disabled={!motionModule || Boolean(aiDemoStatus)}
            style={{
              background: "rgba(47, 214, 163, 0.14)",
              borderColor: "rgba(47, 214, 163, 0.45)",
              color: "#6ee7b7",
              fontWeight: 700,
            }}
            title="可视化演示 AI 自动识别口播并逐轨铺入可编辑动效"
          >
            {aiDemoStatus ? "⚡ AI 建轨中..." : "✨ AI 自动建轨"}
          </button>
          <button
            className="secondary"
            onClick={loadDemo}
            disabled={!motionModule}
            title="一键载入演示编排"
          >
            🎬 示例
          </button>
          <div className="undo-group">
            <button
              disabled={historyStack.length === 0}
              onClick={undo}
              title="撤销 (Ctrl+Z)"
            >
              ↩ 撤销
            </button>
            <button
              disabled={redoStack.length === 0}
              onClick={redo}
              title="重做 (Ctrl+Shift+Z)"
            >
              ↪ 重做
            </button>
          </div>
          <button
            className="icon-button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="切换日夜模式"
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <button
            className="project-save-button"
            disabled={!motionModule || savingProject}
            onClick={() => saveProject(false)}
          >
            {savingProject ? "保存中…" : "保存项目"}
          </button>
          <button
            className="primary"
            disabled={
              definitions.length === 0 ||
              instances.length === 0 ||
              rendering ||
              (sourceIncludesVideo && !videoUrl)
            }
            onClick={renderVideo}
          >
            {rendering
              ? `本机渲染 ${Math.round((renderProgress?.progress ?? 0) * 100)}%`
              : exportMode === "composite"
                ? "导出 MP4"
                : exportMode === "overlay-prores"
                  ? "导出透明 MOV"
                  : "导出透明 WebM"}
          </button>
        </div>
      </header>

      <main>
        <aside className="left-panel">
          <div className="panel-title">
            <span>素材与组件</span>
            <em>MANIFEST V1</em>
          </div>
          <div className="section-label project-heading">
            <span>本地项目</span>
            <em>{projects.length}</em>
          </div>
          <div className="project-editor">
            <input
              aria-label="项目名称"
              value={projectName}
              maxLength={80}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="输入项目名称"
            />
            <div className="project-actions">
              <button
                disabled={!motionModule || savingProject}
                onClick={() => saveProject(false)}
              >
                保存
              </button>
              <button
                disabled={!motionModule || savingProject}
                onClick={() => saveProject(true)}
              >
                另存为
              </button>
            </div>
            <small>编辑会自动保存草稿；刷新页面可直接恢复。</small>
          </div>
          {projects.length > 0 ? (
            <div className="project-list">
              {projects.map((project) => (
                <button
                  className={`project-item ${
                    project.id === activeProjectId ? "active" : ""
                  }`}
                  key={project.id}
                  onClick={() => openProject(project)}
                  title={`打开 ${project.name}`}
                >
                  <span>
                    <b>{project.name}</b>
                    <em>{project.instanceCount} 个组件</em>
                  </span>
                  <small>
                    {project.videoName} ·{" "}
                    {new Date(project.updatedAt).toLocaleString("zh-CN")}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            <div className="project-empty">保存后会出现在这里</div>
          )}
          <button
            className="import-card"
            onClick={() => videoInput.current?.click()}
          >
            <b>＋ 导入原视频</b>
            <span>{videoName}</span>
          </button>
          <button
            className="import-card"
            onClick={() => componentInput.current?.click()}
          >
            <b>⌘ 导入 Remotion TSX</b>
            <span>{componentName}</span>
          </button>
          <button
            className="import-card"
            onClick={() => srtInput.current?.click()}
            title="解析 SRT 字幕，自动生成常驻字幕层和关键句金句卡"
          >
            <b>≡ 导入 SRT 字幕铺卡</b>
            <span>按字幕句自动编排（可撤销）</span>
          </button>
          {srtSummary ? <div className="srt-summary">{srtSummary}</div> : null}
          <input
            ref={videoInput}
            hidden
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                importVideo(file).catch((error) =>
                  setNotice({ tone: "error", text: error.message }),
                );
              }
              event.currentTarget.value = "";
            }}
          />
          <input
            ref={componentInput}
            hidden
            type="file"
            accept=".tsx,.jsx"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                importComponent(file).catch((error) =>
                  setNotice({ tone: "error", text: error.message }),
                );
              }
              event.currentTarget.value = "";
            }}
          />

          <input
            ref={srtInput}
            hidden
            type="file"
            accept=".srt,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                importSrt(file).catch((error) =>
                  setNotice({ tone: "error", text: error.message }),
                );
              }
              event.currentTarget.value = "";
            }}
          />

          <div className="section-label catalog-heading">
            <span>完整组件类型库</span>
            <em>{BUILT_IN_COMPONENT_COUNT}</em>
          </div>
          <div className="component-catalog">
            {BUILT_IN_CATALOG.map((category) => {
              const availableCount = category.items.filter((item) =>
                catalogDefinitionMap.has(item.ids[0]),
              ).length;
              return (
                <details
                  className="catalog-category"
                  open={openCatalogCategories.includes(category.id)}
                  key={category.id}
                  onToggle={(event) => {
                    const isOpen = event.currentTarget.open;
                    setOpenCatalogCategories((current) => {
                      const alreadyOpen = current.includes(category.id);
                      if (isOpen === alreadyOpen) return current;
                      return isOpen
                        ? [...current, category.id]
                        : current.filter((id) => id !== category.id);
                    });
                  }}
                >
                  <summary>
                    <span>{category.name}</span>
                    <em>
                      {availableCount}/{category.items.length}
                    </em>
                  </summary>
                  <div className="catalog-grid">
                    {category.items.map((item) => {
                      const definition = catalogDefinitionMap.get(item.ids[0]);
                      const isAvailable = Boolean(definition);
                      const isBuiltIn = definition
                        ? isBuiltInDefinition(definition)
                        : false;
                      return (
                        <button
                          className={`catalog-item ${
                            isAvailable ? "available" : "planned"
                          } ${isBuiltIn ? "builtin" : "ai-version"
                          } ${
                            definition &&
                            selectedDefinition?.id === definition.id
                              ? "active"
                              : ""
                          }`}
                          disabled={!definition}
                          key={item.ids[0]}
                          onClick={() =>
                            definition ? addInstance(definition.id) : undefined
                          }
                          title={
                            definition
                              ? `${definition.description} · 点击添加到当前时刻`
                              : `${item.ids[0]} · 暂无可用版本`
                          }
                          aria-label={
                            definition
                              ? `添加组件 ${item.name}`
                              : `组件 ${item.name} 暂不可用`
                          }
                        >
                          <span>{item.name}</span>
                          <small>
                            {definition
                              ? `${isBuiltIn ? "内置" : "AI"} · ${definition.glyph}`
                              : item.ids[0]}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </details>
              );
            })}
            {customDefinitions.length > 0 ? (
              <details className="catalog-category">
                <summary>
                  <span>本文件自定义</span>
                  <em>{customDefinitions.length}</em>
                </summary>
                <div className="catalog-grid">
                  {customDefinitions.map((definition) => (
                    <button
                      className={`catalog-item available ${
                        selectedDefinition?.id === definition.id ? "active" : ""
                      }`}
                      key={definition.id}
                      onClick={() => addInstance(definition.id)}
                      title={`${definition.description} · 点击添加`}
                      aria-label={`添加组件 ${definition.name}`}
                    >
                      <span>{definition.name}</span>
                      <small>{definition.glyph}</small>
                    </button>
                  ))}
                </div>
              </details>
            ) : null}
          </div>

          <div className="section-label history-heading">
            <span>历史导入文件</span>
            <em>{componentHistory.length}</em>
          </div>
          <div className="history-list">
            {componentHistory.map((item) => (
              <button
                className={`history-item ${
                  activeComponentId === item.id ? "active" : ""
                }`}
                key={item.id}
                onClick={() =>
                  activateHistoryItem(item).catch((error) =>
                    setNotice({ tone: "error", text: error.message }),
                  )
                }
              >
                <span>{item.name}</span>
                <small>
                  {new Date(item.importedAt).toLocaleString("zh-CN")}
                </small>
              </button>
            ))}
          </div>

          <div className="safety-note">
            <b>安全编译 · 自动识别</b>
            <span>
              {BUILT_IN_COMPONENT_COUNT} 种内置模板均可直接添加；导入同类型 AI
              动效后自动优先使用 AI 版本。仅允许 React / Remotion
              导入，禁止网络请求、动态脚本和 Node 系统接口。
            </span>
          </div>
        </aside>

        <section className="workspace">
          <div className="workspace-toolbar">
            <span>
              1920 × 1080 · {fps} FPS · {instances.length} 个实例
            </span>
            <span>{formatTime(timelineSeconds)}</span>
          </div>
          <div className="stage-shell">
            <div
              className="player-wrap"
              onPointerDown={beginMarqueeSelection}
            >
              {motionModule ? (
                <Player
                  ref={playerRef}
                  component={StudioPreviewComposition}
                  inputProps={previewInputProps}
                  durationInFrames={durationInFrames}
                  fps={fps}
                  compositionWidth={1920}
                  compositionHeight={1080}
                  controls
                  loop={false}
                  clickToPlay={false}
                  acknowledgeRemotionLicense
                  style={{ width: "100%", aspectRatio: "16 / 9" }}
                />
              ) : (
                <div className="loading">正在启动 Remotion Player…</div>
              )}
              {visibleCanvasItems.map(
                ({ instance, definition, stackIndex }) => {
                  const isSelected = selectedInstanceIdSet.has(instance.id);
                  const isPrimary = selectedInstanceId === instance.id;
                  return (
                    <div
                      className={`canvas-selection ${
                        isSelected ? "selected" : ""
                      } ${isPrimary ? "primary" : ""}`}
                      key={instance.id}
                      role="button"
                      aria-label={`选择预览组件 ${definition.name}`}
                      aria-pressed={isSelected}
                      style={{
                        left: `${
                          ((instance.position.x +
                            definition.bounds.x * instance.position.scale) /
                            1920) *
                          100
                        }%`,
                        top: `${
                          ((instance.position.y +
                            definition.bounds.y * instance.position.scale) /
                            1080) *
                          100
                        }%`,
                        width: `${(definition.bounds.width / 1920) * 100}%`,
                        height: `${(definition.bounds.height / 1080) * 100}%`,
                        transform: `scale(${instance.position.scale})`,
                        transformOrigin: "0 0",
                        zIndex: isSelected ? 40 + stackIndex : 20 + stackIndex,
                      }}
                      onPointerDown={(event) =>
                        beginCanvasTransform(event, "move", instance)
                      }
                      onContextMenu={(event) =>
                        showComponentMenu(event, "preview", instance.id)
                      }
                      title={
                        isSelected && selectedInstanceIds.length > 1
                          ? `已选 ${selectedInstanceIds.length} 个组件，拖动可整体移动`
                          : "点击选中；拖动移动；右键复制或删除"
                      }
                    >
                      {isSelected ? (
                        <span className="canvas-selection-label">
                          {isPrimary && selectedInstanceIds.length > 1
                            ? `${definition.name} · ${selectedInstanceIds.length} 个已选`
                            : definition.name}
                        </span>
                      ) : null}
                      {isPrimary && selectedInstanceIds.length === 1 ? (
                        <span
                          className="canvas-scale-handle"
                          aria-hidden="true"
                          onPointerDown={(event) =>
                            beginCanvasTransform(event, "scale", instance)
                          }
                        />
                      ) : null}
                    </div>
                  );
                },
              )}
              {marquee ? (
                <div
                  className="canvas-marquee"
                  style={{
                    left: `${marquee.left}%`,
                    top: `${marquee.top}%`,
                    width: `${marquee.width}%`,
                    height: `${marquee.height}%`,
                  }}
                  aria-hidden="true"
                />
              ) : null}
              {snapLines.v ? (
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 0,
                    bottom: 0,
                    width: 1.5,
                    background: "rgba(47,214,163,0.8)",
                    boxShadow: "0 0 10px rgba(47,214,163,0.7)",
                    zIndex: 55,
                    pointerEvents: "none",
                  }}
                />
              ) : null}
              {snapLines.h ? (
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: 0,
                    right: 0,
                    height: 1.5,
                    background: "rgba(47,214,163,0.8)",
                    boxShadow: "0 0 10px rgba(47,214,163,0.7)",
                    zIndex: 55,
                    pointerEvents: "none",
                  }}
                />
              ) : null}
            </div>
          </div>

          <div
            className="timeline"
            style={{
              height: timelineHeight,
              flexBasis: timelineHeight,
            }}
          >
            <button
              className="timeline-resize-handle"
              onPointerDown={beginTimelineResize}
              aria-label="拖动调整时间轴高度"
              title="向上拖动扩大时间轴"
            >
              <span />
            </button>
            <div
              className="playhead timeline-playhead"
              style={{
                left: `calc(84px + (100% - 98px) * ${playheadPercent / 100})`,
              }}
              aria-hidden="true"
            />
            <div className="timeline-head">
              <strong>多轨时间轴</strong>
              <div>
                <span className="playhead-readout">
                  播放头 {formatTime(currentFrame / fps)}
                </span>
                <span>{instances.length} 个组件实例</span>
              </div>
            </div>
            <div
              className="ruler"
              onClick={(event) => seekFromPointer(event, event.currentTarget)}
              title="点击跳转到此时刻"
            >
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} style={{ left: `${index * 20}%` }}>
                  {formatTime((timelineSeconds * index) / 5)}
                </span>
              ))}
            </div>
            <div
              className="timeline-tracks"
              onPointerDown={beginTimelineMarquee}
            >
              {instances.length > 0 ? (
                instances.map((instance, index) => {
                  const definition = definitionMap.get(instance.componentId);
                  if (!definition) return null;
                  const leftPercent =
                    (instance.startFrame / durationInFrames) * 100;
                  const widthPercent =
                    (instance.durationInFrames / durationInFrames) * 100;
                  return (
                    <div className="timeline-track-row" key={instance.id}>
                      <button
                        className={`track-label-button ${
                          selectedInstanceIdSet.has(instance.id) ? "active" : ""
                        }`}
                        onClick={() => selectOnlyInstance(instance.id)}
                        title={definition.name}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </button>
                      <div
                        className="track-body"
                        onClick={(event) => {
                          if (event.target === event.currentTarget) {
                            seekFromPointer(event, event.currentTarget);
                          }
                        }}
                      >
                        <div
                          className={`clip ${
                            selectedInstanceIdSet.has(instance.id)
                              ? "selected"
                              : ""
                          }`}
                          data-instance-id={instance.id}
                          style={{
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                            ...(CATEGORY_CLIP_COLORS[definition.category]
                              ? {
                                  background: `linear-gradient(145deg, ${CATEGORY_CLIP_COLORS[definition.category][0]}, ${CATEGORY_CLIP_COLORS[definition.category][1]})`,
                                }
                              : {}),
                          }}
                          onPointerDown={(event) =>
                            beginTimelineDrag(event, instance, "move")
                          }
                          onContextMenu={(event) =>
                            showComponentMenu(event, "timeline", instance.id)
                          }
                          title="拖动移动；拖动两侧调整长度；右键复制或删除"
                        >
                          <button
                            className="clip-handle left"
                            onPointerDown={(event) =>
                              beginTimelineDrag(event, instance, "left")
                            }
                            aria-label={`调整 ${definition.name} 开始时间`}
                          />
                          <span>{definition.name}</span>
                          <button
                            className="clip-handle right"
                            onPointerDown={(event) =>
                              beginTimelineDrag(event, instance, "right")
                            }
                            aria-label={`调整 ${definition.name} 结束时间`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="empty-timeline">
                  从左侧组件清单点击添加一个组件
                </div>
              )}
              {timelineMarquee ? (
                <div
                  className="timeline-marquee"
                  style={{
                    left: `${timelineMarquee.left}%`,
                    top: `${timelineMarquee.top}%`,
                    width: `${timelineMarquee.width}%`,
                    height: `${timelineMarquee.height}%`,
                  }}
                  aria-hidden="true"
                />
              ) : null}
            </div>

            <button
              className="lint-fab"
              onClick={() => setLintPanelOpen((open) => !open)}
              title="编排体检：检查时间越界、快闪、占位文案、空档与叠卡"
            >
              <span
                className={`lint-count ${
                  lintErrorCount > 0
                    ? "has-error"
                    : lintIssues.length > 0
                      ? ""
                      : "clean"
                }`}
              >
                {lintErrorCount > 0
                  ? lintErrorCount
                  : lintIssues.length > 0
                    ? lintIssues.length
                    : "✓"}
              </span>
              编排体检
            </button>
            {lintPanelOpen ? (
              <div className="lint-panel">
                <div className="lint-panel-head">
                  <span>编排体检 · {lintIssues.length} 条建议</span>
                  <button onClick={() => setLintPanelOpen(false)}>✕</button>
                </div>
                <div className="lint-list">
                  {lintIssues.length === 0 ? (
                    <div className="lint-clean">✓ 没有发现问题，编排很干净</div>
                  ) : (
                    lintIssues.map((issue) => (
                      <div
                        className={`lint-item ${issue.severity}`}
                        key={issue.key}
                      >
                        <span className="lint-badge">{issue.rule}</span>
                        <span className="lint-text">
                          {issue.text}
                          <small>{issue.detail}</small>
                        </span>
                        {issue.instanceId ? (
                          <>
                            <button
                              className="lint-ignore"
                              onClick={() => {
                                const instance = instances.find(
                                  (candidate) =>
                                    candidate.id === issue.instanceId,
                                );
                                if (instance) {
                                  selectOnlyInstance(instance.id);
                                  playerRef.current?.seekTo(
                                    instance.startFrame,
                                  );
                                  setCurrentFrame(instance.startFrame);
                                }
                              }}
                              title="跳转到该组件"
                            >
                              定位
                            </button>
                            <button
                              className="lint-ignore"
                              onClick={() => ignoreLintIssue(issue.key)}
                              title="忽略这条建议"
                            >
                              忽略
                            </button>
                          </>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
            <div className="kbd-bar">
              <span>
                <kbd>空格</kbd> 播放
              </span>
              <span>
                <kbd>←→</kbd> 逐帧
              </span>
              <span>
                <kbd>Ctrl+D</kbd> 复制
              </span>
              <span>
                <kbd>Del</kbd> 删除
              </span>
              <span>
                <kbd>Ctrl+Z</kbd> 撤销
              </span>
            </div>
          </div>
        </section>

        <aside className="right-panel">
          <div className="panel-title">
            <span>参数调整</span>
            <em>{selectedDefinition?.category ?? "NO SELECTION"}</em>
          </div>
          <div className="section-label">
            <span>导出格式</span>
          </div>
          <div className="export-modes">
            {(
              [
                ["composite", "合成 MP4（含原视频与原声）", "动效直接烤进画面，成片即用"],
                ["overlay-prores", "透明动效层 MOV（ProRes 4444）", "不带底视频，拖进剪映盖在原片上"],
                ["overlay-webm", "透明动效层 WebM（VP8 Alpha）", "体积更小的透明层，同样置顶轨道使用"],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                className={`export-mode ${exportMode === value ? "active" : ""}`}
                key={value}
                onClick={() => setExportMode(value)}
              >
                <span className="mode-dot" />
                <span>
                  <b>{label}</b>
                  <small>{hint}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="section-label">
            <span>全局强调色</span>
            <em>一键重着色</em>
          </div>
          <div className="recolor-row">
            {["#2fd6a3", "#5c8fdd", "#d9b45a", "#f87171", "#c084fc", "#38bdf8"].map(
              (color) => (
                <button
                  className="recolor-swatch"
                  key={color}
                  style={{ background: color }}
                  onClick={() => applyAccentColor(color)}
                  title={`把所有组件的强调色换成 ${color}`}
                />
              ),
            )}
          </div>
          {selectedInstanceIds.length > 1 ? (
            <>
              <div className="section-label">
                <span>对齐 · 已选 {selectedInstanceIds.length} 个</span>
              </div>
              <div className="align-row">
                <button onClick={() => alignSelected("left")} title="左对齐">⭰</button>
                <button onClick={() => alignSelected("hcenter")} title="水平居中">⭤</button>
                <button onClick={() => alignSelected("right")} title="右对齐">⭲</button>
                <button onClick={() => alignSelected("top")} title="顶对齐">⭱</button>
                <button onClick={() => alignSelected("vcenter")} title="垂直居中">⭥</button>
                <button onClick={() => alignSelected("bottom")} title="底对齐">⭳</button>
              </div>
            </>
          ) : null}
          {selectedInstance && selectedDefinition ? (
            <>
              <div className="selected-summary">
                <b>{selectedDefinition.name}</b>
                <span>{selectedDefinition.description}</span>
                {selectedInstanceIds.length > 1 ? (
                  <small>
                    已框选 {selectedInstanceIds.length} 个组件，拖动任一选框可整体移动
                  </small>
                ) : null}
              </div>
              {(
                Object.entries(selectedDefinition.propsSchema) as Array<
                  [string, MotionPropSchema]
                >
              ).map(([key, schema]) =>
                renderPropControl(key, schema, selectedInstance.props[key]),
              )}
              <div className="section-label">画布变换</div>
              {[
                ["水平位置", "x", -960, 960, 1],
                ["垂直位置", "y", -540, 540, 1],
                ["缩放", "scale", 0.1, 3, 0.01],
              ].map(([label, key, min, max, step]) => {
                const numericKey = key as "x" | "y" | "scale";
                const value = selectedInstance.position[numericKey];
                return (
                  <label key={numericKey}>
                    <span>
                      {label}
                      <output>
                        {value.toFixed(numericKey === "scale" ? 2 : 0)}
                      </output>
                    </span>
                    <input
                      type="range"
                      min={Number(min)}
                      max={Number(max)}
                      step={Number(step)}
                      value={value}
                      onInput={(event) => {
                        const nextValue = Number(
                          (event.target as HTMLInputElement).value,
                        );
                        updateInstance(selectedInstance.id, (instance) => ({
                          ...instance,
                          position: {
                            ...instance.position,
                            [numericKey]: nextValue,
                          },
                        }));
                      }}
                    />
                  </label>
                );
              })}
              <label>
                <span>
                  背景透明度
                  <output>
                    {Math.round((1 - selectedInstance.backgroundOpacity) * 100)}
                    %
                  </output>
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={Math.round(
                    (1 - selectedInstance.backgroundOpacity) * 100,
                  )}
                  onInput={(event) => {
                    const transparency = Number(
                      (event.target as HTMLInputElement).value,
                    );
                    updateInstance(selectedInstance.id, (instance) => ({
                      ...instance,
                      backgroundOpacity: 1 - transparency / 100,
                    }));
                  }}
                />
              </label>
              <button
                className="secondary"
                onClick={() =>
                  updateInstance(selectedInstance.id, (instance) => ({
                    ...instance,
                    position: { ...selectedDefinition.defaultPosition },
                    backgroundOpacity: 0.9,
                  }))
                }
              >
                重置当前组件
              </button>
            </>
          ) : (
            <div className="right-empty">在画布或时间轴选择一个组件</div>
          )}
          {sourceIncludesVideo ? (
            <p className="hint">
              当前源码包含 Video，工作台会使用已导入原视频进行统一合成。
            </p>
          ) : null}
          {rendering && renderProgress ? (
            <div className="render-progress">
              <div className="render-progress-heading">
                <b>{renderProgress.stage}</b>
                <strong>{Math.round(renderProgress.progress * 100)}%</strong>
              </div>
              <div
                className="render-progress-track"
                role="progressbar"
                aria-label="本机渲染进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(renderProgress.progress * 100)}
              >
                <i
                  style={{
                    width: `${Math.max(1, renderProgress.progress * 100)}%`,
                  }}
                />
              </div>
              <span>
                已渲染{" "}
                {Math.max(
                  renderProgress.renderedFrames,
                  renderProgress.encodedFrames,
                ).toLocaleString()}{" "}
                / {renderProgress.totalFrames.toLocaleString()} 帧
              </span>
              <small>
                {formatRenderRemaining(renderProgress.estimatedRemainingMs)}
              </small>
            </div>
          ) : null}
          {renderResult ? (
            <div className="render-result">
              <b>本地导出完成</b>
              <span>{renderResult.fileName}</span>
              <a href={renderResult.downloadUrl} download>
                下载 / 打开 MP4
              </a>
              <small>{renderResult.outputLocation}</small>
            </div>
          ) : null}
        </aside>
      </main>

      {notice ? (
        <button
          className={`toast ${notice.tone}`}
          onClick={() => setNotice(null)}
        >
          {notice.text}
        </button>
      ) : null}
      {contextMenu ? (
        <>
          <div
            className="context-dismiss-layer"
            onPointerDown={() => setContextMenu(null)}
          />
          <div
            className="component-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <small>
              {contextMenu.source === "preview" ? "预览组件" : "时间轴组件"}
              {contextMenu.instanceIds.length > 1
                ? ` · 已选 ${contextMenu.instanceIds.length} 个`
                : ""}
            </small>
            <button
              className="copy-action"
              onClick={() => duplicateInstances(contextMenu.instanceIds)}
            >
              复制组件
            </button>
            <button
              className="delete-action"
              onClick={() => deleteInstances(contextMenu.instanceIds)}
            >
              删除组件
            </button>
          </div>
        </>
      ) : null}
      {aiDemoStatus ? (
        <div
          style={{
            position: "fixed",
            top: 66,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 850,
            padding: "8px 18px",
            borderRadius: 999,
            background: "rgba(6, 15, 28, 0.92)",
            border: "1.5px solid #2fd6a3",
            color: "#6ee7b7",
            fontSize: 13,
            fontWeight: 800,
            boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
          }}
        >
          {aiDemoStatus}
        </div>
      ) : null}

      {templateCenterOpen ? (
        <TemplateCenterPanel
          isProEdition={isProEdition}
          onClose={() => setTemplateCenterOpen(false)}
          onApplyTemplate={applyCloudTemplate}
          onOpenApiSettings={() => setApiSettingsOpen(true)}
        />
      ) : null}

      {apiSettingsOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 999,
            background: "rgba(9, 13, 22, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setApiSettingsOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#111827",
              color: "#f8fafc",
              border: "1px solid #334155",
              borderRadius: 14,
              padding: 22,
              boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <strong style={{ fontSize: 16 }}>⚙️ AI 接口设置（OpenAI / Anthropic 兼容）</strong>
              <button className="secondary" onClick={() => setApiSettingsOpen(false)} style={{ padding: "4px 10px" }}>✕</button>
            </div>
            <div style={{ display: "grid", gap: 12, fontSize: 13 }}>
              <label style={{ display: "grid", gap: 5 }}>
                <span style={{ color: "#cbd5e1", fontWeight: 600 }}>API Base URL</span>
                <input
                  value={apiBaseUrl}
                  onChange={(e) => setApiBaseUrl(e.target.value)}
                  placeholder="https://maxapi.vip/v1"
                  style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #334155", background: "#0b0f19", color: "#fff" }}
                />
              </label>
              <label style={{ display: "grid", gap: 5 }}>
                <span style={{ color: "#cbd5e1", fontWeight: 600 }}>API Key（仅保存在本地，不上传服务器）</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #334155", background: "#0b0f19", color: "#fff" }}
                />
              </label>
              <label style={{ display: "grid", gap: 5 }}>
                <span style={{ color: "#cbd5e1", fontWeight: 600 }}>默认模型名称</span>
                <input
                  value={apiModel}
                  onChange={(e) => setApiModel(e.target.value)}
                  placeholder="claude-sonnet-4-20250514"
                  style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #334155", background: "#0b0f19", color: "#fff" }}
                />
              </label>
              <div style={{ padding: "10px 12px", borderRadius: 10, background: "rgba(37, 99, 235, 0.14)", border: "1px solid rgba(96, 165, 250, 0.35)", fontSize: 12.5, lineHeight: 1.6, color: "#bfdbfe" }}>
                🔑 <strong>暂无稳定 API Key？</strong>支持任意官方或兼容中转 Key；如需国内直连 Claude / GPT / Gemini，可使用站长自测稳定中转：{" "}
                <a href="https://maxapi.vip/register?aff=JnG8" target="_blank" rel="noopener noreferrer" style={{ color: "#6ee7b7", textDecoration: "underline", fontWeight: 700 }}>
                  前往注册获取 API Key ↗
                </a>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button className="secondary" onClick={() => setApiSettingsOpen(false)}>取消</button>
                <button className="primary" onClick={saveApiSettings}>保存配置</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root element");
}

const globalWithStudioRoot = globalThis as typeof globalThis & {
  __motionStudioRoot?: ReturnType<typeof createRoot>;
};
const studioRoot =
  globalWithStudioRoot.__motionStudioRoot ?? createRoot(rootElement);
globalWithStudioRoot.__motionStudioRoot = studioRoot;

studioRoot.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
