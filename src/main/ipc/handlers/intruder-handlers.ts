import { ipcMain, BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'
import {
  IntruderAttack,
  parsePositions,
  type IntruderConfig,
  type IntruderResult,
  type IntruderProgress
} from '../../engines/intruder-engine'

const activeAttacks = new Map<string, IntruderAttack>()

export function registerIntruderHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('intruder:start', async (_event, rawConfig: {
    attackType: string
    requestTemplate: string
    baseUrl: string
    payloadSets: Array<{
      items: string[]
      prefix?: string
      suffix?: string
      encoding?: string
    }>
    throttleMs?: number
    concurrency?: number
    maxRequests?: number
    followRedirects?: boolean
    timeout?: number
    grepPatterns?: string[]
  }) => {
    try {
      if (!rawConfig || !rawConfig.requestTemplate) {
        return { success: false, error: 'Request template is required' }
      }

      const attackId = randomUUID()
      const positions = parsePositions(rawConfig.requestTemplate)

      if (positions.length === 0) {
        return { success: false, error: 'No payload positions found. Mark positions with § delimiters.' }
      }

      const config: IntruderConfig = {
        id: attackId,
        attackType: (rawConfig.attackType as IntruderConfig['attackType']) || 'sniper',
        requestTemplate: rawConfig.requestTemplate,
        baseUrl: rawConfig.baseUrl || '',
        positions,
        payloadSets: (rawConfig.payloadSets || []).map((s) => ({
          items: s.items || [],
          prefix: s.prefix || '',
          suffix: s.suffix || '',
          encoding: (s.encoding as 'none' | 'url' | 'base64' | 'html') || 'none'
        })),
        throttleMs: rawConfig.throttleMs || 0,
        concurrency: rawConfig.concurrency || 5,
        maxRequests: rawConfig.maxRequests || 10000,
        followRedirects: rawConfig.followRedirects ?? false,
        timeout: rawConfig.timeout || 30000,
        grepPatterns: rawConfig.grepPatterns || []
      }

      const attack = new IntruderAttack(config)
      activeAttacks.set(attackId, attack)

      attack.on('result', (result: IntruderResult) => {
        const win = getMainWindow()
        if (win && !win.isDestroyed()) {
          win.webContents.send('event:intruder-result', { attackId, result })
        }
      })

      attack.on('progress', (progress: IntruderProgress) => {
        const win = getMainWindow()
        if (win && !win.isDestroyed()) {
          win.webContents.send('event:intruder-progress', progress)
        }
      })

      attack.run().finally(() => {
        activeAttacks.delete(attackId)
      })

      return { success: true, data: { attackId, total: attack.getProgress().total } }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('intruder:stop', async (_event, attackId: string) => {
    try {
      const attack = activeAttacks.get(attackId)
      if (attack) {
        attack.cancel()
        activeAttacks.delete(attackId)
        return { success: true, data: true }
      }
      return { success: false, error: 'Attack not found' }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('intruder:status', async (_event, attackId: string) => {
    try {
      const attack = activeAttacks.get(attackId)
      if (attack) {
        return { success: true, data: attack.getProgress() }
      }
      return { success: true, data: null }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })
}
