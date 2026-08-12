# Kanvis Studio

> Local-first, browser-based video editing workbench with a CapCut-aligned timeline, AI-assisted caption editing, and pluggable render engines.

Kanvis Studio is the standalone editing workbench that powers [Kanvis Video](https://github.com/Kanvis-chen/kanvis-video). It can also be embedded into other applications (Codex plugin, Obsidian plugin coming soon, or any web app via the MCP/HTTP API).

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

Open the URL printed in the terminal. A privacy-safe demo fixture is included for local verification.

### Open a project

```bash
# Open a specific project directory
pnpm start --project /path/to/your/project

# Or open from the MCP/HTTP API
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

## Support the author and get Q&A

If Kanvis Studio helps you, you can support its continued development. Paid support includes access to the Q&A community, where you can exchange ideas and receive answers from the author.

Scan the QR code or open the [Q&A community guide](https://mp.weixin.qq.com/s/TmEo0UmFubuD-7Ugiwi82Q) for details.

[![Paid Q&A community QR code](assets/paid-qa-community-qrcode.png)](https://mp.weixin.qq.com/s/TmEo0UmFubuD-7Ugiwi82Q)

## License

MIT. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency and reference notices.
