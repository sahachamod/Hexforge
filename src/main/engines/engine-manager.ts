import { BrowserWindow } from 'electron'
import { registerProxyHandlers } from '../ipc/handlers/proxy-handlers'
import { registerRepeaterHandlers } from '../ipc/handlers/repeater-handlers'
import { registerIntruderHandlers } from '../ipc/handlers/intruder-handlers'
import { registerScannerHandlers } from '../ipc/handlers/scanner-handlers'
import { registerFindingHandlers } from '../ipc/handlers/finding-handlers'
import { registerBrowserHandlers } from '../ipc/handlers/browser-handlers'
import { registerXSStrikeHandlers } from '../engines/xsstrike-engine'
import { registerExportHandlers } from '../ipc/handlers/export-handlers'
import { registerReportHandlers } from '../ipc/handlers/report-handlers'
import { registerSequencerHandlers } from '../engines/sequencer-engine'
import { registerSessionHandlers } from '../engines/session-engine'
import { registerWebSocketHandlers } from '../engines/websocket-engine'
import { registerMatchReplaceHandlers } from '../engines/match-replace-engine'
import { registerCollaboratorHandlers } from '../engines/collaborator-engine'
import { registerAIHandlers } from '../engines/ai-engine'
import { registerAIDetectHandlers } from '../engines/ai-detect-engine'

let mainWindow: BrowserWindow | null = null

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function emitToRenderer(channel: string, ...args: unknown[]): void {
  mainWindow?.webContents.send(channel, ...args)
}

export function registerAllEngineHandlers(win: BrowserWindow): void {
  mainWindow = win

  const handlers: [string, () => void][] = [
    ['proxy', () => registerProxyHandlers(win)],
    ['repeater', () => registerRepeaterHandlers()],
    ['intruder', () => registerIntruderHandlers(() => mainWindow)],
    ['scanner', () => registerScannerHandlers(win)],
    ['findings', () => registerFindingHandlers()],
    ['browser', () => registerBrowserHandlers()],
    ['xsstrike', () => registerXSStrikeHandlers()],
    ['websocket', () => registerWebSocketHandlers()],
    ['match-replace', () => registerMatchReplaceHandlers()],
    ['collaborator', () => registerCollaboratorHandlers()],
    ['export', () => registerExportHandlers()],
    ['reports', () => registerReportHandlers()],
    ['sequencer', () => registerSequencerHandlers()],
    ['session', () => registerSessionHandlers()],
    ['ai', () => registerAIHandlers(() => mainWindow)],
    ['ai-detect', () => registerAIDetectHandlers()]
  ]

  for (const [name, register] of handlers) {
    try {
      register()
      console.log(`[Engine] ${name} registered`)
    } catch (e) {
      console.warn(`[Engine] ${name} failed:`, (e as Error).message)
    }
  }
}

export async function shutdownAllEngines(): Promise<void> {
  console.log('[Engine] Shutting down all engines...')
}
