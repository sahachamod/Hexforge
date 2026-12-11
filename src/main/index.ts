import { app, BrowserWindow, Menu, ipcMain } from 'electron'
import { join } from 'path'
import { initDatabase, closeDatabase, hasPreviousSession, wipePreviousSession, getSessionStats } from './database'
import { registerIpcHandlers } from './ipc'
import { registerAllEngineHandlers, shutdownAllEngines } from './engines/engine-manager'

app.commandLine.appendSwitch('remote-debugging-port', '9222')

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1024,
    minHeight: 700,
    title: 'HexForge',
    backgroundColor: '#0f1117',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    frame: process.platform !== 'linux',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  buildMenu()
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'HexForge',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => mainWindow?.webContents.send('navigate', '/settings') },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { role: 'close' }
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
  // Session persistence handlers — registered before DB init
  ipcMain.handle('session:check-previous', async () => {
    try {
      const hasData = hasPreviousSession()
      if (hasData) {
        const stats = getSessionStats()
        return { success: true, data: { hasPrevious: true, ...stats } }
      }
      return { success: true, data: { hasPrevious: false } }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('session:resume-previous', async () => {
    try {
      initDatabase()
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('session:start-fresh', async () => {
    try {
      wipePreviousSession()
      initDatabase()
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // Check for previous session before initializing DB
  const previousSessionExists = hasPreviousSession()

  if (!previousSessionExists) {
    initDatabase()
  }

  registerIpcHandlers()
  createWindow()

  if (mainWindow) {
    registerAllEngineHandlers(mainWindow)

    if (process.env.ELECTRON_RENDERER_URL) {
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    }

    mainWindow.webContents.on('did-finish-load', () => {
      if (previousSessionExists) {
        mainWindow?.webContents.send('session:previous-found', getSessionStats())
      } else {
        setTimeout(() => {
          mainWindow?.webContents.executeJavaScript(
            `window.omega.proxy.start().catch(() => {})`
          ).catch(() => {})
        }, 1500)
      }
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  shutdownAllEngines()
  closeDatabase()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  shutdownAllEngines()
  closeDatabase()
})
