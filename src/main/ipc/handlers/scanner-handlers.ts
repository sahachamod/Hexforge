import { ipcMain, BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'
import { IpcChannels } from '../../../shared/types/ipc'
import type { IpcResponse } from '../../../shared/types/ipc'
import { getScannerEngine } from '../../engines/scanner-engine'
import { getCrawlerEngine } from '../../engines/crawler-engine'
import { db } from '../../database'

export function registerScannerHandlers(mainWindow: BrowserWindow): void {
  const scanner = getScannerEngine()
  const crawler = getCrawlerEngine()

  function safeSend(channel: string, data: unknown): void {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, data)
      }
    } catch { /* window may be closed */ }
  }

  scanner.on('progress', (progress) => {
    safeSend(IpcChannels.EVENT_SCAN_PROGRESS, progress)
  })

  scanner.on('finding', (finding) => {
    safeSend(IpcChannels.EVENT_SCAN_FINDING, finding)
  })

  scanner.on('complete', (_result) => {
    safeSend(IpcChannels.EVENT_SCAN_PROGRESS, {
      ...scanner.getStatus(),
      status: 'completed'
    })
  })

  scanner.on('error', (err) => {
    safeSend(IpcChannels.EVENT_SCAN_PROGRESS, {
      ...scanner.getStatus(),
      status: 'error',
      error: err.error
    })
  })

  ipcMain.handle(IpcChannels.SCANNER_START, async (_event, config: any): Promise<IpcResponse> => {
    try {
      const scanId = scanner.startScan({
        id: randomUUID(),
        projectId: config.projectId,
        targetUrl: config.targetUrl || '',
        scanType: config.scanType || 'passive',
        checkCategories: config.checkCategories || [],
        maxRequests: config.maxRequests || 10000,
        concurrency: config.concurrency || 5,
        respectScope: config.respectScope ?? true
      })
      return { success: true, data: { scanId } }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.SCANNER_STOP, async (): Promise<IpcResponse> => {
    try {
      scanner.stopScan()
      return { success: true }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.SCANNER_STATUS, async (): Promise<IpcResponse> => {
    try {
      const status = scanner.getStatus()
      return { success: true, data: status }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.SCANNER_FINDINGS, async (_event, params: any): Promise<IpcResponse> => {
    try {
      const { projectId, severity, limit = 100, offset = 0 } = params || {}
      let query = 'SELECT * FROM findings WHERE project_id = ?'
      const queryParams: any[] = [projectId]

      if (severity) {
        query += ' AND severity = ?'
        queryParams.push(severity)
      }

      query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
      queryParams.push(limit, offset)

      const rows = db().prepare(query).all(...queryParams)
      return { success: true, data: rows }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Crawler handlers (using same prefix pattern)
  ipcMain.handle('crawler:start', async (_event, config: any): Promise<IpcResponse> => {
    try {
      const crawlId = crawler.startCrawl({
        id: randomUUID(),
        projectId: config.projectId,
        seedUrl: config.seedUrl,
        maxDepth: config.maxDepth || 3,
        maxRequests: config.maxRequests || 500,
        concurrency: config.concurrency || 3,
        respectScope: config.respectScope ?? true,
        includeHosts: config.includeHosts || [],
        excludePaths: config.excludePaths || ['/logout', '/signout', '/delete'],
        followRedirects: config.followRedirects ?? true
      })
      return { success: true, data: { crawlId } }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('crawler:stop', async (): Promise<IpcResponse> => {
    try {
      crawler.stopCrawl()
      return { success: true }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('crawler:status', async (): Promise<IpcResponse> => {
    try {
      return { success: true, data: crawler.getStatus() }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
