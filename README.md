# KANVIS 动效工作台

> **对齐剪映直觉的本地 AI 动效剪辑工作台（React + Remotion）**  
> 集成了多轨时间轴编排、69 种内置基础动效模板、云端模板中心、SRT 字幕驱动铺卡、编排体检与透明 MOV/WebM 导出。

---

## 🎬 效果演示视频

<video src="https://github.com/Kanvis-chen/kanvis-studio/raw/main/assets/demo_v3.mp4" controls width="100%"></video>

（如果当前浏览器未自动加载播放器，可直接点击观看：[demo_v3.mp4](https://github.com/Kanvis-chen/kanvis-studio/raw/main/assets/demo_v3.mp4)）

---

## 🖥️ 工作台界面（当前版本实拍）

![KANVIS 动效工作台当前界面](./assets/ui_studio_v4.png)

---

## ✨ 核心功能

- **多轨时间轴编辑器**：拖动、裁剪、吸附、多选对齐、撤销/重做与全套剪辑快捷键
- **🎬 云端模板中心**：按「口播 / 知识讲解 / 视觉创意 / 产品宣传」及「横版 / 竖版」筛选，支持悬浮视频预览与一键套用体验模板
- **69 种内置基础动效 + 开放式 TSX 协议**：遵循 `remotion-motion-studio.protocol.md`，可用 AI 自动生成动效包直接导入
- **SRT 字幕一键铺卡 & 编排体检**：自动根据字幕时间轴铺设动效，并在导出前检查时间越界、快闪卡与叠卡冲突
- **多格式无损导出**：支持合成 MP4、透明背景 MOV（ProRes 4444）与透明 WebM，可直接拖入剪映叠在原片上

---

## 🚀 快速启动（Windows / macOS）

1. 安装 **Node.js 20+**
2. 安装依赖并启动工作台：
   ```bash
   npm install
   npm run start
   ```
3. 浏览器打开 `http://127.0.0.1:41735`，点击顶栏 **「🎬 模板中心」** 或 **「🎬 示例」** 即可体验。

---

## ⚙️ AI 接口与 API Key 配置

工作台右上角内置 **「⚙️ API 设置」**，支持任意 OpenAI / Anthropic 兼容接口（配置仅保存在本机浏览器，不上传服务器）。  
- 若暂无海外官方 API Key，可使用支持国内直连的兼容中转接口（按量计费，支持 Claude / GPT / Gemini）：  
  👉 [https://maxapi.vip/register?aff=JnG8](https://maxapi.vip/register?aff=JnG8)

---

## 🔗 相关入口

- **官方网站（更多工具演示与完整模板库）**：[https://kanvis-chen.github.io/kanvis-site/](https://kanvis-chen.github.io/kanvis-site/)
- **交流与合作**：微信 `CXYX011`
- **¥399 永久答疑群说明**：[公众号文章](https://mp.weixin.qq.com/s/4dPWx-6p5-vXBbEScx5U3w)（扫码见下方）

## 支持作者与答疑

若本项目对你有帮助，可一次性买断加入永久答疑群（399 元，不是年费），并附赠知识库。

- 说明与购买：[**介绍一下我的商业社群圈子（附开源商业方法论+实战经验）**](https://mp.weixin.qq.com/s/4dPWx-6p5-vXBbEScx5U3w)
- 付款后加微信 `CXYX011`（备注「社群」）

<p>
  <a href="https://mp.weixin.qq.com/s/4dPWx-6p5-vXBbEScx5U3w">
    <img src="assets/wechat-article-qr.png" alt="微信扫码阅读《介绍一下我的商业社群圈子（附开源商业方法论+实战经验）》" width="180" />
  </a>
  <br />
  <sub>微信扫码阅读全文：《介绍一下我的商业社群圈子（附开源商业方法论+实战经验）》</sub>
</p>

详情以文章为准，请勿仅凭此处摘要下单。
