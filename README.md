# Kanvis Studio

> Local-first, browser-based video editing workbench with a CapCut-aligned timeline, AI-assisted caption editing, and pluggable render engines.

Kanvis Studio is the standalone editing workbench that powers [Kanvis Video](https://github.com/Kanvis-chen/kanvis-video). It can also be embedded into other applications (Codex plugin, Obsidian plugin coming soon, or any web app via the MCP/HTTP API).

<p align="center">
  <a href="https://github.com/Kanvis-chen/kanvis-studio#quick-start">
    <img src="demo/kanvis-tutorial-promo/media/demo-poster.jpg" alt="打开 Kanvis Studio 教程成片演示" width="720" />
  </a>
  <br />
  <em>Clone 后运行 <code>pnpm start</code>，监视器上的「全屏演示导出」就是这条教程成片按钮。</em>
</p>

## What it does

- **CapCut-aligned timeline** — always-visible multi-track timeline with drag, trim, ripple delete, magnetic snapping, and J/K/L playback shortcuts
- **Visual canvas** — selectable, draggable, resizable layers with live preview
- **Caption editor** — AI-assisted subtitle timing, style presets, and per-word styling
- **Multi-layer editing** — text, images, video, picture-in-picture, auto-subtitles, zoom effects, transitions
- **Three creation modes** — faceless animation, avatar presenter, real-footage enhancement
- **Local-first** — projects stay on your filesystem; no cloud required
- **Pluggable engines** — HyperFrames adapter built-in; FFmpeg and other renderers can be added
- **MCP server included** — expose editing operations to any MCP-compatible AI agent

## Quick start

Requirements: Node.js 22+, pnpm 9.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

`pnpm start` opens the browser workbench and **automatically loads** the bundled tutorial film at `demo/kanvis-tutorial-promo`:

- Timeline already contains the talking-head underlay plus **code-based, draggable, editable** motion-component layers
- Press play / Space to watch the cut without creating anything
- The monitor button **全屏演示导出** is this film: it shows a live thumbnail of the current preview and opens the fullscreen code-to-timeline demo
- Template center lists the official motion templates; each can be previewed and applied onto the timeline
- `pnpm start:50fx` still opens the 50-lens catalog project at `demo/50fx-showcase`

The terminal prints the local URL (typically `http://127.0.0.1:19450/`).

### Open another project

`pnpm start` already passes `--project` to the CLI. To open a different folder, call the binary directly:

```bash
node ./bin/visualhyper.mjs start --project /path/to/your/project
# sample fixture
pnpm start:sample
```

## Architecture

```
packages/
├── core/                  # Project & artifact data contracts, operations
├── ui/                    # React editing interface (timeline, canvas, inspectors)
├── server/                # HTTP + MCP server, project store, preview manager
├── hyperframes-adapter/   # HyperFrames render engine integration
├── mcp-server/            # MCP protocol tools for AI agents
├── digital-human-provider # Avatar/digital-human provider boundary
└── codex-client/          # Codex embedded-app client
```

## Use as a library / embed

### Embed in a web app

The `packages/ui` React components and `packages/server` HTTP API can be composed into larger applications. See `bin/start-panel.mjs` for the standalone entry point.

### MCP integration

The built-in MCP server exposes operations like opening projects, moving clips, trimming, adding layers, and triggering renders. Configure your MCP client to point to:

```json
{
  "mcpServers": {
    "kanvis-studio": {
      "command": "node",
      "args": ["./dist/mcp-server.mjs"],
      "cwd": "/path/to/kanvis-studio"
    }
  }
}
```

### Obsidian plugin (coming soon)

We are building an Obsidian plugin that embeds Kanvis Studio directly in your vault, so you can create and edit video projects alongside your notes. Star/watch this repo for updates.

## Related projects

- [**Kanvis Video**](https://github.com/Kanvis-chen/kanvis-video) — The end-to-end AI video production Skill (includes Kanvis Studio as its built-in workbench). This is the main project if you want the full AI-powered video workflow.

## What Kanvis Studio does NOT include

This workbench focuses on editing. It intentionally does not include:

- Customer/project management, batch queues, billing, or publishing
- Commercial CapCut/JianYing draft-package importers
- Private template packs or client assets
- Hosted infrastructure or managed production service

Those capabilities live in Kanvis Video or separate commercial offerings.

## Development

```bash
pnpm install
pnpm build
pnpm test        # run unit tests
pnpm dev         # start dev server with HMR
```


## 支持作者与答疑

若本开源工作台对你有帮助，可一次性买断加入永久答疑群（399 元，不是年费），并附赠知识库。

- 说明与购买：[微信文章](https://mp.weixin.qq.com/s/4dPWx-6p5-vXBbEScx5U3w)
- 付款后加微信 `CXYX011`（备注「社群」）

详情以文章为准，请勿仅凭此处摘要下单。

## License

MIT. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency and reference notices.
