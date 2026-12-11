<div align="center">

<!-- Animated Logo -->
<img src="src/renderer/assets/logo.svg" width="140" alt="HexForge Logo" />

<br/>

# HexForge

### Web Application Penetration Testing Suite

<p align="center">
  <a href="#features"><img src="https://img.shields.io/badge/40%2B-Security_Tools-00d4ff?style=for-the-badge&labelColor=0d1117" alt="40+ Tools" /></a>
  <a href="#-getting-started"><img src="https://img.shields.io/badge/Cross_Platform-Windows%20|%20macOS%20|%20Linux-7c3aed?style=for-the-badge&labelColor=0d1117" alt="Cross Platform" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f43f5e?style=for-the-badge&labelColor=0d1117" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind" />
</p>

<br/>

<p align="center">
  <picture>
    <img src="screenshots/hexforge-app.png" width="700" alt="HexForge Dashboard" style="border-radius: 12px;" />
  </picture>
</p>

<br/>

<p align="center">
  <b>A standalone, offline-first desktop application for professional web security testing.</b><br/>
  <sub>No cloud backend. No external APIs. No subscriptions. Everything runs locally.</sub>
</p>

</div>

<br/>

---

<br/>

## Why HexForge?

```
 You shouldn't need a cloud subscription to test your own applications.
```

HexForge is a complete penetration testing environment that runs entirely on your machine. Intercept traffic, fuzz endpoints, scan for vulnerabilities, and generate reports — all without sending a single byte to third-party servers.

<br/>

## Features

<table>
<tr>
<td width="50%">

### Proxy & Interception
- **HTTP/HTTPS Proxy** — Intercept, inspect, modify, and forward traffic with full TLS interception
- **WebSocket Proxy** — Real-time WebSocket message capture and manipulation
- **Match & Replace** — Automatic request/response modification rules
- **Proxy Chaining** — Route traffic through upstream proxies
- **TLS Certificate Management** — Auto-generated CA with one-click browser install

</td>
<td width="50%">

### Testing & Fuzzing
- **Repeater** — Manual request editor with tabs, history, and collections
- **Intruder** — Automated payload attacks (Sniper, Battering Ram, Pitchfork, Cluster Bomb)
- **Scanner** — Passive + active vulnerability detection with configurable rule engine
- **Crawler** — Automatic site crawling and endpoint discovery
- **API Tester** — REST and GraphQL endpoint testing

</td>
</tr>
<tr>
<td width="50%">

### AI-Powered Analysis
- **AI Chat** — Built-in security assistant for analysis guidance
- **Auto Pentest** — AI-driven automated penetration testing workflows
- **Traffic Analyzer** — Intelligent pattern recognition in HTTP traffic

</td>
<td width="50%">

### Tools & Utilities
- **Decoder** — URL, Base64, HTML, Hex, JWT encoding/decoding
- **Comparer** — Side-by-side request/response diff viewer
- **Sequencer** — Token randomness and entropy analysis
- **DOM Analysis** — Client-side JavaScript and DOM inspection
- **Clickjacking Tester** — Frame injection vulnerability checker

</td>
</tr>
<tr>
<td width="50%">

### Vulnerability Management
- **Findings Dashboard** — Centralized vulnerability tracking with severity classification
- **Verification Workflow** — Mark findings as verified, false positive, or accepted risk
- **Remediation Tracking** — Track fix progress across findings
- **Collaborator** — Out-of-band interaction server for blind vulnerability detection

</td>
<td width="50%">

### Reporting & Research
- **Report Generator** — Export findings to professional report templates
- **Cheat Sheets** — Built-in XSS, SQLi, and payload reference library
- **XSStrike Scanner** — Integrated XSS detection engine
- **Plugin System** — Extend functionality with custom extensions
- **Session Analyzer** — Cookie and session token analysis

</td>
</tr>
</table>

<br/>

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Electron Main Process                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐  │
│  │  Proxy   │  │ Scanner  │  │ Intruder │  │ Report │  │
│  │  Engine  │  │  Engine  │  │  Engine  │  │ Engine │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └───┬────┘  │
│       │              │              │             │       │
│       └──────────────┴──────┬───────┴─────────────┘      │
│                             │                            │
│                    ┌────────┴────────┐                   │
│                    │  SQLite (WAL)   │                   │
│                    │   better-sqlite3│                   │
│                    └────────┬────────┘                   │
│                             │                            │
├─────────────── IPC Bridge ──┤                            │
│                             │                            │
│              ┌──────────────┴──────────────┐             │
│              │    Renderer Process (React)  │             │
│              │  ┌────────┐  ┌────────────┐ │             │
│              │  │Zustand │  │ TanStack   │ │             │
│              │  │ Store  │  │   Query    │ │             │
│              │  └────────┘  └────────────┘ │             │
│              └─────────────────────────────┘             │
└─────────────────────────────────────────────────────────┘
```

<br/>

## Getting Started

### Prerequisites

| Requirement | Version |
|---|---|
| Node.js | 20+ |
| npm | 10+ |

### Install

```bash
git clone https://github.com/sahachamod/Hexforge.git
cd Hexforge
npm install
```

> If `electron` install scripts are blocked:
> ```bash
> npm install-scripts approve electron@33.2.0 better-sqlite3@11.10.0
> npm install
> ```

### Development

```bash
npm run dev
```

Launches the Electron app with Vite hot-reload for instant feedback.

### Build

```bash
npm run package          # Build for current platform
npm run package:linux    # Linux  → AppImage, DEB
npm run package:win      # Windows → NSIS installer
npm run package:mac      # macOS  → DMG
```

<br/>

## Tech Stack

<div align="center">

| Layer | Technology | Purpose |
|:---:|:---:|:---:|
| **Desktop** | Electron 33 | Cross-platform runtime |
| **UI** | React 18 + TypeScript | Component-driven interface |
| **Styling** | Tailwind CSS 3.4 | Utility-first dark theme |
| **State** | Zustand + TanStack Query | Reactive state management |
| **Database** | SQLite (WAL mode) | Persistent local storage |
| **Build** | Vite via electron-vite | Fast builds + HMR |
| **Code Editor** | Monaco Editor | In-app request editing |
| **Packaging** | electron-builder | Native installers |

</div>

<br/>

## Security Model

HexForge handles sensitive data by design. The security architecture enforces:

- **Process isolation** — Context isolation and sandbox enabled on all renderer windows
- **No Node.js in renderer** — Zero Node.js APIs exposed to the browser context
- **Strict CSP** — Content Security Policy headers on all pages
- **Scope enforcement** — Active scanning requires explicit target scope configuration
- **Local-only storage** — Certificate keys stored in user data directory, never in renderer memory

> **Warning:** Active scanning sends test payloads to targets. Only use on systems you are authorized to test.

<br/>

## Project Structure

```
hexforge/
├── src/
│   ├── main/           # Electron main process — engines, IPC, database
│   ├── preload/        # Context bridge — secure API surface
│   ├── renderer/       # React UI — pages, components, stores
│   │   ├── components/
│   │   │   ├── layout/     # Sidebar, Header, StatusBar, AI Panel
│   │   │   └── pages/      # 38 feature pages
│   │   ├── stores/         # Zustand state stores
│   │   └── data/           # Cheatsheet payloads
│   └── shared/         # Types and constants shared across processes
├── resources/          # Build resources and icons
└── screenshots/        # Application screenshots
```

<br/>

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` | Command palette / search |
| `Ctrl+I` | Toggle proxy intercept |
| `Ctrl+R` | Send to repeater |
| `Ctrl+Shift+I` | Open DevTools |

<br/>

## License

MIT — see [LICENSE](LICENSE) for details.

<br/>

---

<div align="center">
<sub>Built for security professionals who value privacy and control.</sub>
</div>
