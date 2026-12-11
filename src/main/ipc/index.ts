import { ipcMain, app, shell, BrowserWindow } from 'electron'
import { IpcChannels } from '../../shared/types/ipc'
import type { IpcResponse } from '../../shared/types/ipc'
import * as projectService from '../services/project-service'
import * as settingsService from '../services/settings-service'

function wrapHandler<T>(handler: (...args: unknown[]) => T) {
  return async (_event: Electron.IpcMainInvokeEvent, ...args: unknown[]): Promise<IpcResponse<T>> => {
    try {
      const data = await handler(...args)
      return { success: true, data }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      console.error('[IPC Error]', message)
      return { success: false, error: message }
    }
  }
}

export function registerIpcHandlers(): void {
  // Projects
  ipcMain.handle(IpcChannels.PROJECT_CREATE, wrapHandler(
    (name: unknown, description: unknown) => projectService.createProject(String(name), String(description || ''))
  ))
  ipcMain.handle(IpcChannels.PROJECT_LIST, wrapHandler(
    () => projectService.listProjects()
  ))
  ipcMain.handle(IpcChannels.PROJECT_GET, wrapHandler(
    (id: unknown) => projectService.getProject(String(id))
  ))
  ipcMain.handle(IpcChannels.PROJECT_UPDATE, wrapHandler(
    (id: unknown, updates: unknown) => projectService.updateProject(String(id), updates as Parameters<typeof projectService.updateProject>[1])
  ))
  ipcMain.handle(IpcChannels.PROJECT_DELETE, wrapHandler(
    (id: unknown) => projectService.deleteProject(String(id))
  ))
  ipcMain.handle(IpcChannels.PROJECT_SWITCH, wrapHandler(
    (id: unknown) => projectService.switchProject(String(id))
  ))
  ipcMain.handle(IpcChannels.PROJECT_GET_ACTIVE, wrapHandler(
    () => projectService.getActiveProject()
  ))

  // Settings
  ipcMain.handle(IpcChannels.SETTINGS_GET, wrapHandler(
    (key: unknown) => settingsService.getSetting(key as Parameters<typeof settingsService.getSetting>[0])
  ))
  ipcMain.handle(IpcChannels.SETTINGS_SET, wrapHandler(
    (key: unknown, value: unknown) => settingsService.setSetting(
      key as Parameters<typeof settingsService.setSetting>[0],
      value as Parameters<typeof settingsService.setSetting>[1]
    )
  ))
  ipcMain.handle(IpcChannels.SETTINGS_GET_ALL, wrapHandler(
    () => settingsService.getAllSettings()
  ))

  // App
  ipcMain.handle(IpcChannels.APP_GET_VERSION, wrapHandler(
    () => app.getVersion()
  ))
  ipcMain.handle(IpcChannels.APP_GET_PATH, wrapHandler(
    (name: unknown) => app.getPath(name as Parameters<typeof app.getPath>[0])
  ))
  ipcMain.handle(IpcChannels.APP_OPEN_EXTERNAL, wrapHandler(
    (url: unknown) => shell.openExternal(String(url))
  ))
  ipcMain.handle(IpcChannels.APP_PLATFORM, wrapHandler(
    () => process.platform
  ))

  // Window
  ipcMain.on(IpcChannels.WINDOW_MINIMIZE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.on(IpcChannels.WINDOW_MAXIMIZE, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  })
  ipcMain.on(IpcChannels.WINDOW_CLOSE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
}
