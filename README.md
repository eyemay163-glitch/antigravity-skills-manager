# Antigravity Skills Manager

A lightweight, native **MCP App** plugin for **Google Antigravity** that lets you inspect, toggle on/off, preview, and safely delete installed Agent Skills directly inside Antigravity — no external desktop apps, no manual folder hunting.

一款专为 **Google Antigravity** 打造的轻量原生 **MCP App** 插件：直接在软件左侧栏或右侧边栏可视化管理所有已安装 Skill，支持一键无损开关、预览 `SKILL.md` 与安全删除，无需切去文件管理器。

---

## Features / 核心特性

- **Native Antigravity UI**: Opens full-page from the left sidebar (`Skills Manager`) or in the conversation side pane, automatically matching Antigravity's light/dark theme.
- **Zero Background Footprint**: Runs as a standard stdio MCP server managed by Antigravity — starts only when Antigravity opens and exits cleanly (`<10ms`) when Antigravity closes or disables the plugin.
- **Non-Destructive Toggle**: Turn any user skill off or on with one click (moves cleanly between `skills/` and sibling `.skills-disabled/` without deleting files).
- **Per-Skill Update**: Individually update skills installed via `npx skills` (`.skill-lock.json`) or `git clone` (`git pull --ff-only`) right from the list.
- **One-Click Plugin Self-Update**: Check for new releases and self-update Skills Manager directly from the header (`git pull --ff-only`, zero rebuild required).
- **Safe Delete & Symlink Protection**: Confirmation dialog before deletion; detects symlinks/junctions and unlinks safely without touching target directories; cleans `.skill-lock.json` entries automatically.
- **Read-Only Built-in Protection**: Built-in Antigravity skills are clearly badged and protected from accidental modification.
- **Multi-Scope & Bilingual**: Scans global directories (`~/.agents/skills`, `~/.gemini/config/skills`, `~/.gemini/antigravity/skills`), optional project workspaces, and switches seamlessly between English and Chinese (`EN / 中`).
- **Zero-Dependency Install**: Pre-bundled single-file server (`dist/server.mjs`) and UI (`dist/app.html`) — just clone and use with Node.js (`>= 20`), no `npm install` required.

---

## Quick Install / 一行命令安装

**Prerequisite / 前置要求**: Node.js `>= 20` and Google Antigravity.

### Windows (PowerShell)

```powershell
git clone https://github.com/eyemay163-glitch/antigravity-skills-manager "$env:USERPROFILE\.gemini\config\plugins\skills-manager"
```

### macOS / Linux

```bash
git clone https://github.com/eyemay163-glitch/antigravity-skills-manager ~/.gemini/config/plugins/skills-manager
```

After cloning, refresh or restart Antigravity once. You will see **Skills Manager** in the left sidebar (and in the side pane `+` menu).

安装完成后刷新或重启一次 Antigravity，即可在软件左侧栏看到 **Skills Manager** 入口。

### Update / 更新

```powershell
# Windows (PowerShell)
git -C "$env:USERPROFILE\.gemini\config\plugins\skills-manager" pull
```

```bash
# macOS / Linux
git -C ~/.gemini/config/plugins/skills-manager pull
```

### Uninstall / 卸载

Open **Plugins -> Installed -> Skills Manager** in Antigravity and click Uninstall, or simply delete the `~/.gemini/config/plugins/skills-manager` folder.

---

## How Toggle & Delete Work / 工作原理

| Action | Behavior |
| :--- | :--- |
| **Disable (Toggle Off)** | Atomically moves `<root>/skills/<name>` to `<root>/.skills-disabled/<name>`. Zero file loss; takes effect in new conversations. |
| **Enable (Toggle On)** | Moves the folder back to `<root>/skills/<name>` (also restores legacy `SKILL.md.disabled` files). |
| **Delete (Regular Folder)** | Permanently removes the skill directory after confirmation and cleans matching entries in `~/.agents/.skill-lock.json`. |
| **Delete (Symlink / Junction)** | Removes **only the link**; the original target folder stays untouched. |

---

## Development / 本地开发与构建

Only needed if you want to modify the source code:

```bash
npm install
npm run build   # Bundles dist/app.html and zero-dependency dist/server.mjs
npm test        # Runs isolated zero-node_modules MCP stdio smoke tests
```

## License

[MIT](./LICENSE)
