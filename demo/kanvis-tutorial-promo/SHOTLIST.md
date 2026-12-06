# Kanvis Studio 教程宣传片 1:1 可编辑拆镜表（55.300s / 1659f @ 30fps）

- 对应成片：`KanvisStudio最新版_50特效与调用教程宣传片_1080p30.mp4`（1920×1080 @ 30fps，1659 帧 / 55.300s）
- 对应字幕：`KanvisStudio最新版_50特效与调用教程宣传片_纯净零错字字幕.srt`（8 条独立字幕，已导入 `visualhyper.project.json`）
- 底片：`media/avatar_clean.mp4`（干净口播底片）+ `media/avatar_fg_01.webm`（透明抠像前景）
- 实拍贴图：`media/wall_case_1.jpg`、`media/wall_case_2.jpg`、`media/wall_case_3.jpg`、`media/workbench_clean_a.jpg`、`media/workbench_clean_autocut.jpg`

| 镜号 | 起止时间 (s) | 精确帧区间 (30fps) | 片中角标 | 图层 ID / 组件 | 构图与可编辑属性 |
|------|--------------|--------------------|----------|----------------|------------------|
| 01 | 0.00–6.17 | 0–185 | 无 | `video-avatar-clean` + `caption-main` | 全屏干净口播 + 底部独立零错字字幕 |
| 02 | 6.17–8.33 | 185–250 (65f) | `#01/50 \| 人后大字视差 \| 人物互动` | `fx-01-text-behind` (`TextBehindSubject`) + `video-fg-01` (`avatar_fg_01.webm`) | 底层口播虚化 (`backdropBlur: 6`) → 中层立体大字「十年之约 / A DECADE STORY · EP.01」→ 前景真透明抠像人物 |
| 03 | 8.33–10.70 | 250–321 (71f) | `#02/50 \| 关键词隧道 \| 字幕花字` | `fx-02-keyword-tunnel` (`KeywordTunnel`) | `#14151a` 深底 + 中心蓝紫光晕 + 22 个 AI 关键词沿黄金角椭圆 Z 轴穿屏 |
| 04 | 10.70–13.23 | 321–397 (76f) | `#03/50 \| 照片墙推轨 \| 素材呈现` | `fx-03-photo-wall` (`PhotoWallPan`) | 深色展墙 + 3 张实拍贴图（峡湾/雪山/瀑布）与白底标签，全景 → 推近案例一（其余压暗虚化）→ 向右推轨 |
| 05 | 13.23–15.43 | 397–463 (66f) | `#05/50 \| 聚焦压暗切换 \| 强调标注` | `fx-05-data-focus` (`DataFocusTable`) + `pip-05-circle` | 「2024 财年 · 分部门经营数据」四行表格 + SVG 镂空遮罩压暗 + 橙色发光焦点行切换（云与 AI → 智能硬件）+ 左下圆形口播 PIP |
| 06 | 15.43–17.87 | 463–536 (73f) | `#06/50 \| 手绘圈重点 \| 强调标注` | `fx-06-paper-circle` (`PaperNoteCircled`) + `pip-06-card` | 左侧两行文案 + 橙色双圈手绘描边动画 + 右侧竖版圆角口播视频卡 |
| 07 | 17.87–20.27 | 536–608 (72f) | `#07/50 \| 荧光笔高亮扫过 \| 强调标注` | `fx-07-report-highlighter` (`ReportHighlighter`) | 居中白底投影卡片「《2024 年度宏观经济报告》· 第 42 页」五段正文 + 第 3 行明黄荧光笔自左向右扫过 |
| 08 | 20.27–20.53 | 608–616 (8f) | `#08/50 \| 手绘圈注箭头 \| 强调标注` | `fx-08-product-arrow` (`ProductArrowCard`) | 居中商品卡片「『限时特惠』某品牌无线耳机 ¥299 / ¥899」+ 规格/脚注 + 橙色手绘箭头 |
| 09 | 20.53–21.23 | 616–637 (21f) | `#13/50 \| 人物缩位让台 \| 人物互动` | `video-avatar-clean` + `fx-09-closeup-badge` (`ChartRankCard` badge-only) | 缩位前全屏口播近景 + 左上角 `#13/50` 角标 |
| 10 | 21.23–22.70 | 637–681 (44f) | `#13/50 \| 人物缩位让台 \| 人物互动` | `fx-10-rank-card` (`ChartRankCard`) + `pip-10-circle` | 右侧「韩国综合股价指数 · 年末收盘 / 2,398 → 4,062」6 柱灰图 (2020–2025) + 左下大圆形口播 PIP |
| 11 | 22.70–24.87 | 681–746 (65f) | `#21/50 \| 柱状增长 \| 数据信息图` | `fx-11-bar-chart` (`BarChart`, light) + `pip-11-card` | 左侧「数据说话」7 根阶梯橙柱（1月–7月）+ 橙色「增长 42%」胶囊 + 右侧竖版圆角口播视频卡 |
| 12 | 24.87–27.03 | 746–811 (65f) | `#31/50 \| 玻璃代码走读 \| 素材呈现` | `fx-12-code-walk` (`CodeWalkGlass`) | 暖暗底色 + 10 行 Remotion/Typewriter 语法高亮代码 + 磨砂玻璃聚光带逐行下移 |
| 13a | 27.03–37.80 | 811–1134 (323f) | 无 | `fx-13a-workbench` (`WorkbenchScreen`, studio) + `pip-13-workbench` | 无字幕工作台主界面贴图 + 动态红色时间轴播放头 + 右下圆角实时口播 PIP |
| 13b | 37.80–41.03 | 1134–1231 (97f) | 无 | `fx-13b-autocut` (`WorkbenchScreen`, autocut) + `pip-13-workbench` | 无字幕 KANVIS AUTO-CUT 界面贴图 + 黄色发光播放头 + 右下圆角实时口播 PIP |
| 14a/b/c | 41.03–48.10 | 1231–1443 (212f) | 无 | `fx-14a/b/c` (`SiteGalleryScreen`) + `pip-14a-site-fg` + `pip-14-website` | 100% 矢量可编辑官网动效模板库，依次切播 `1/50 人后大字视差`（含舞台内实拍透明抠像人物）、`2/50 关键词隧道`、`3/50 照片墙推轨` + 右下实时口播 PIP |
| 15 | 48.10–55.30 | 1443–1659 (216f) | 无 | `video-avatar-clean` + `caption-main` | 全屏干净口播 + 结尾引导字幕「评论区留言工作流，我看到直接发你」 |
