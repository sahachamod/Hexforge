<div align="center">

<img src="src/renderer/assets/logo.svg" width="150" alt="HexForge Logo" />

<br/>
<br/>

# ⬡ HexForge

**Next-Generation Web Application Penetration Testing Suite**

<br/>

[![Security Tools](https://img.shields.io/badge/40%2B-Security_Tools-00d4ff?style=for-the-badge&labelColor=0d1117)](https://github.com/sahachamod/Hexforge)
[![AI Powered](https://img.shields.io/badge/AI-Powered-7c3aed?style=for-the-badge&labelColor=0d1117)](https://github.com/sahachamod/Hexforge)
[![Cross Platform](https://img.shields.io/badge/Windows%20|%20macOS%20|%20Linux-f43f5e?style=for-the-badge&labelColor=0d1117)](https://github.com/sahachamod/Hexforge)
[![MIT License](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge&labelColor=0d1117)](LICENSE)

<br/>

<p>
  <img src="https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img src="https://img.shields.io/badge/Tailwind-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img src="https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/32K+-Lines_of_Code-orange?style=flat-square" />
</p>

<br/>

<img src="screenshots/hexforge-app.png" width="750" alt="HexForge Dashboard" />

<br/>
<br/>

**Standalone. Offline-first. No cloud. No subscriptions. Everything runs on your machine.**

<sub>32,000+ lines of TypeScript · 20 backend engines · 93 source files · 38 tool pages</sub>

</div>

<br/>

---

<br/>

## ⚡ Quick Install

<table>
<tr>
<td width="50%">

### 🐧 Linux (one command)
```bash
curl -fsSL https://raw.githubusercontent.com/sahachamod/Hexforge/main/install.sh | sudo bash
```

</td>
<td width="50%">

### 🪟 Windows (PowerShell as Admin)
```powershell
Set-ExecutionPolicy Bypass -Scope Process
irm https://raw.githubusercontent.com/sahachamod/Hexforge/main/install.ps1 | iex
```

</td>
</tr>
</table>

### Manual Install (all platforms)

```bash
git clone https://github.com/sahachamod/Hexforge.git
cd Hexforge
npm install
npm run dev        # Development with hot-reload
npm run package    # Build installer for your platform
```

<br/>

---

<br/>

## 🧠 AI-First Security Testing

> **HexForge is the first pentest suite that auto-detects and integrates with your local AI tools.**

<table>
<tr>
<td width="60">🤖</td>
<td><b>Auto-Detects 24+ AI Agents</b> — Claude Code, Codex CLI, Gemini CLI, aider, OpenCode, Kilo Code, Copilot, Cline, Continue, Cursor, Windsurf, Goose, Amp, Open Interpreter, and more</td>
</tr>
<tr>
<td>🧪</td>
<td><b>Auto-Detects Local Models</b> — Ollama, LM Studio, llama.cpp, LocalAI, Jan — lists every model you have downloaded</td>
</tr>
<tr>
<td>🔑</td>
<td><b>Detects API Keys</b> — Anthropic, OpenAI, Google, Mistral, Groq, Cohere, DeepSeek, xAI, AWS Bedrock, Azure OpenAI</td>
</tr>
<tr>
<td>🧬</td>
<td><b>AI-Powered Pentesting</b> — AI Chat assistant, automated pentest workflows, intelligent traffic analysis, smart payload generation</td>
</tr>
<tr>
<td>🔌</td>
<td><b>VS Code Extension Detection</b> — Finds Copilot, Cline, Cody, Codeium, Supermaven, Amazon Q, Claude Code extensions</td>
</tr>
</table>

<br/>

---

<br/>

## 🛡️ Features

<table>
<tr>
<td width="50%">

### 🔀 Proxy & Interception
- **HTTP/HTTPS Proxy** — Full TLS MITM interception with dynamic cert generation
- **WebSocket Proxy** — Real-time message capture and manipulation
- **Match & Replace** — Auto-modify requests/responses with regex rules
- **Proxy Chaining** — Route through upstream proxies (Tor, corporate)
- **TLS Certificate Manager** — Auto-generated CA, one-click browser install

</td>
<td width="50%">

### ⚔️ Testing & Fuzzing
- **Repeater** — Manual request editor with tabs, hex view, history
- **Intruder** — Sniper, Battering Ram, Pitchfork, Cluster Bomb attacks
- **Scanner** — Passive + active vuln detection with rule engine
- **JS-Aware Crawler** — Renders SPAs, captures AJAX endpoints, finds hidden forms
- **API Tester** — REST and GraphQL endpoint testing

</td>
</tr>
<tr>
<td width="50%">

### 🕷️ JS Rendering Engine
- **Built-in Chromium** — Uses Electron's browser, zero extra download
- **SPA Support** — Renders React, Vue, Angular apps fully
- **AJAX Capture** — Intercepts fetch() and XMLHttpRequest calls
- **Dynamic Discovery** — Scrolls pages, clicks tabs, expands accordions
- **Hidden Form Detection** — Finds JS-injected forms and CSRF tokens

</td>
<td width="50%">

### 🔧 Tools & Utilities
- **Decoder** — URL, Base64, HTML, Hex, JWT, Unicode
- **Comparer** — Side-by-side request/response diff
- **Sequencer** — Token randomness and entropy analysis
- **DOM Analysis** — Client-side JS and DOM inspection
- **Clickjacking Tester** — Frame injection checker
- **XSStrike** — Integrated XSS detection engine

</td>
</tr>
<tr>
<td width="50%">

### 🐛 Vulnerability Management
- **Findings Dashboard** — Severity, confidence, verification states
- **Workflow** — Verified → False Positive → Accepted Risk → Remediated
- **Collaborator** — Out-of-band server for blind SSRF/XXE/XSS detection
- **Cheat Sheets** — Built-in XSS, SQLi, payload library

</td>
<td width="50%">

### 💾 Session Persistence
- **Never lose data** — SQLite WAL mode preserves everything on minimize
- **Smart Resume** — On reopen, shows previous session stats
- **Choose your path** — Resume where you left off or start fresh
- **Project Management** — Multiple independent workspaces

</td>
</tr>
</table>

<br/>

---

<br/>

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                      Electron Main Process                       │
│                                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────┐ │
│  │  Proxy   │ │ Scanner  │ │ Intruder │ │ Crawler  │ │  AI   │ │
│  │  Engine  │ │  Engine  │ │  Engine  │ │  Engine  │ │Detect │ │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └───┬───┘ │
│       │             │             │             │           │     │
│  ┌────┴─────┐ ┌─────┴────┐ ┌─────┴────┐ ┌─────┴─────┐     │    │
│  │XSStrike │ │Sequencer │ │Collabor. │ │ Browser   │     │    │
│  │ Engine  │ │ Engine   │ │  Engine  │ │ Renderer  │     │    │
│  └────┬────┘ └────┬─────┘ └────┬─────┘ └────┬──────┘     │    │
│       │            │            │             │            │     │
│       └────────────┴────────────┴──────┬──────┴────────────┘    │
│                                        │                        │
│              ┌─────────────────────────┴──────────────────┐     │
│              │          SQLite (WAL mode)                 │     │
│              │   Projects · Transactions · Findings       │     │
│              │   WebSocket · Match/Replace · Sessions     │     │
│              └─────────────────────────┬─────────────────┘     │
│                                        │                        │
├──────────────── Secure IPC Bridge ─────┤                        │
│                                        │                        │
│              ┌─────────────────────────┴──────────────────┐     │
│              │       Renderer Process (React 18)          │     │
│              │                                            │     │
│              │  ┌──────────┐  ┌────────────┐  ┌────────┐ │     │
│              │  │ Zustand  │  │  TanStack  │  │ Monaco │ │     │
│              │  │  Store   │  │   Query    │  │ Editor │ │     │
│              │  └──────────┘  └────────────┘  └────────┘ │     │
│              │                                            │     │
│              │  38 Tool Pages · Session Restore Dialog    │     │
│              └───────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────┘
```

<br/>

---

<br/>

## 📊 Project Stats

<div align="center">

| Metric | Count |
|:---|:---:|
| Lines of TypeScript | **32,150+** |
| Source files | **93** |
| Backend engines | **20** |
| Tool pages | **38** |
| IPC channels | **60+** |
| Scanner rules | **30+** |
| AI agents detected | **24+** |
| Cheatsheet payloads | **500+** |

</div>

<br/>

---

<br/>

## 🔧 Tech Stack

<div align="center">

| Layer | Technology | Purpose |
|:---:|:---|:---|
| **Runtime** | Electron 33 | Cross-platform desktop shell |
| **UI Framework** | React 18 + TypeScript 5.6 | Type-safe component architecture |
| **Styling** | Tailwind CSS 3.4 | Dark-theme utility-first design |
| **State** | Zustand + TanStack Query | Reactive state + async data |
| **Database** | SQLite via better-sqlite3 | WAL mode, zero-config persistence |
| **Build** | Vite via electron-vite | Sub-second HMR, tree-shaking |
| **Code Editor** | Monaco Editor | VS Code-grade request editing |
| **Crypto** | node-forge | TLS cert generation, CA management |
| **Packaging** | electron-builder | NSIS (Win), DMG (Mac), AppImage (Linux) |
| **JS Rendering** | Electron BrowserWindow | Built-in Chromium, zero extra download |

</div>

<br/>

---

<br/>

## 📁 Project Structure

```
hexforge/
├── src/
│   ├── main/                    # Electron main process
│   │   ├── engines/             # 20 backend engines
│   │   │   ├── proxy-engine.ts          # HTTP/HTTPS MITM proxy
│   │   │   ├── scanner-engine.ts        # Vulnerability scanner
│   │   │   ├── intruder-engine.ts       # Payload fuzzer (4 attack types)
│   │   │   ├── crawler-engine.ts        # Static + JS-aware crawler
│   │   │   ├── browser-renderer.ts      # Chromium JS rendering engine
│   │   │   ├── xsstrike-engine.ts       # XSS detection engine
│   │   │   ├── collaborator-engine.ts   # OOB interaction server
│   │   │   ├── ai-detect-engine.ts      # AI agent/model auto-detection
│   │   │   ├── cert-manager.ts          # TLS CA + cert generation
│   │   │   └── ...                      # 11 more engines
│   │   ├── database/            # SQLite schema + migrations
│   │   ├── ipc/                 # IPC handler registration
│   │   └── services/            # Project + settings services
│   ├── preload/                 # Secure context bridge (60+ API methods)
│   ├── renderer/                # React frontend
│   │   ├── components/
│   │   │   ├── layout/          # Sidebar, Header, StatusBar, AI Panel, Session Dialog
│   │   │   ├── pages/           # 38 feature pages
│   │   │   └── ui/              # Shared components
│   │   ├── stores/              # Zustand state management
│   │   └── data/                # Cheatsheets + payload databases
│   └── shared/                  # Types shared across processes
├── screenshots/                 # App screenshots
├── install.sh                   # Linux one-line installer
├── install.ps1                  # Windows installer/builder
└── electron-builder.yml         # Packaging configuration
```

<br/>

---

<br/>

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|:---|:---|
| `Ctrl+K` | Command palette / quick search |
| `Ctrl+I` | Toggle proxy intercept on/off |
| `Ctrl+R` | Send selected request to repeater |
| `Ctrl+Shift+I` | Open DevTools |
| `Ctrl+,` | Open settings |

<br/>

---

<br/>

## 🔒 Security Model

HexForge is a security tool that handles sensitive data. The architecture enforces defense-in-depth:

| Layer | Protection |
|:---|:---|
| **Process Isolation** | Context isolation + sandbox on all renderer windows |
| **API Surface** | Zero Node.js APIs exposed to browser context |
| **Content Security** | Strict CSP headers on all pages |
| **Scope Enforcement** | Active scanning requires explicit target scope |
| **Key Storage** | Certificate keys in user data dir, never in renderer |
| **Session Safety** | WAL mode prevents data corruption on crash |

> ⚠️ **Active scanning sends test payloads to targets. Only use on systems you are authorized to test.**

<br/>

---

<br/>

## 🛣️ Roadmap

- [ ] Expand scanner to 200+ detection rules
- [ ] Authentication/macro system for logged-in testing
- [ ] Plugin extension API
- [ ] Automated test suite
- [ ] Report PDF export with templates
- [ ] Code signing for Windows/macOS installers
- [ ] Collaborative multi-user mode

<br/>

---

<br/>

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

<br/>

---

<div align="center">

<br/>

**Built for security professionals who value privacy and control.**

<sub>No telemetry. No cloud. No tracking. Your data stays on your machine.</sub>

<br/>

<img src="src/renderer/assets/logo.svg" width="40" alt="HexForge" />

</div>
