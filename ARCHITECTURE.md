# OMEGA Architecture

## Multi-Process Model

OMEGA uses Electron's multi-process architecture for security and stability.

### Main Process (`src/main/`)
- Application lifecycle, window management, native menus
- Database lifecycle (SQLite via better-sqlite3)
- IPC handler registration and routing
- Engine process supervision
- Certificate management
- Logging and error recovery

### Preload (`src/preload/`)
- Strict typed API via `contextBridge.exposeInMainWorld`
- No direct Node.js API exposure to renderer
- Channel allowlisting for event subscriptions

### Renderer (`src/renderer/`)
- React 18 with TypeScript
- Zustand for state management
- TanStack Query for async data
- Tailwind CSS for styling
- Communicates exclusively through `window.omega` IPC bridge

### Engine Processes (`src/main/engines/`)
- **Proxy Engine**: HTTP/HTTPS interception proxy with TLS termination
- **HTTP Client**: Shared networking core (used by Repeater, Intruder, Scanner)
- **Repeater Engine**: Manual request replay
- **Intruder Engine**: Automated payload-based testing
- **Scanner Engine**: Passive and active vulnerability detection
- **Crawler Engine**: Scope-aware site crawling

Engines run in the main process thread pool or as worker threads for CPU-heavy work.
A crash in one engine does not crash the UI.

## IPC Contract

All IPC follows a typed request/response pattern:

```typescript
interface IpcResponse<T> {
  success: boolean
  data?: T
  error?: string
}
```

Channels are defined in `src/shared/types/ipc.ts`. Every handler validates inputs and wraps errors.

Events from main→renderer use `event:*` prefixed channels with an allowlist in the preload.

## Database

SQLite in WAL mode, stored at `{userData}/omega.db`.

### Schema
- **projects** — Project metadata and scope configuration
- **http_transactions** — Full request/response history with indexing
- **findings** — Vulnerability findings with CWE, CVSS, evidence
- **repeater_tabs** — Saved repeater request tabs
- **repeater_history** — Repeater send/response history
- **settings** — Key-value application settings

Foreign keys cascade on project deletion. Large bodies stored inline (future: separate blob storage for >1MB bodies).

## Security Model
- Context isolation enabled, Node integration disabled in renderer
- Strict CSP in index.html
- IPC sender validation and input sanitization
- Certificate private keys stored in app userData, never exposed to renderer
- Scope checks enforced before active testing operations
- Extensions run in isolated utility processes (Phase 7)

## Directory Structure

```
src/
├── main/              # Electron main process
│   ├── index.ts       # App entry, window creation
│   ├── database/      # SQLite schema and migrations
│   ├── engines/       # Proxy, scanner, intruder engines
│   ├── ipc/           # IPC handler registration
│   └── services/      # Business logic (projects, settings)
├── preload/           # contextBridge API
│   └── index.ts
├── renderer/          # React UI
│   ├── App.tsx
│   ├── AppRouter.tsx
│   ├── components/
│   │   ├── layout/    # Sidebar, Header, StatusBar
│   │   └── pages/     # Feature page components
│   ├── stores/        # Zustand state stores
│   └── lib/           # Utilities
└── shared/            # Types shared across processes
    └── types/
        ├── ipc.ts     # IPC channel definitions
        └── models.ts  # Data models and defaults
```
