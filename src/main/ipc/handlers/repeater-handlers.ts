import { ipcMain } from 'electron'
import { sendRequest, cancelRequest } from '../../engines/repeater-engine'

export function registerRepeaterHandlers(): void {
  ipcMain.handle('repeater:send', async (_event, config: {
    method: string
    url: string
    headers: string
    body: string | null
    timeout?: number
    followRedirects?: boolean
  }) => {
    try {
      if (!config || !config.url) {
        return { success: false, error: 'URL is required' }
      }

      const result = await sendRequest({
        method: config.method || 'GET',
        url: config.url,
        headers: config.headers || '',
        body: config.body || null,
        timeout: config.timeout,
        followRedirects: config.followRedirects
      })

      return { success: true, data: result }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('repeater:cancel', async (_event, id: string) => {
    try {
      const cancelled = cancelRequest(id)
      return { success: true, data: cancelled }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })
}
