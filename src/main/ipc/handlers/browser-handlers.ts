import { ipcMain, app } from 'electron'
import { spawn, execSync, ChildProcess } from 'child_process'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { IpcChannels } from '../../../shared/types/ipc'
import type { IpcResponse } from '../../../shared/types/ipc'
import { getCACertPath, isCAGenerated } from '../../engines/cert-manager'

interface BrowserInfo {
  name: string
  id: string
  path: string
  icon: string
}

let activeBrowser: ChildProcess | null = null
let activeBrowserInfo: { id: string; pid: number } | null = null

function detectBrowsers(): BrowserInfo[] {
  const browsers: BrowserInfo[] = []
  const candidates = [
    { name: 'Chromium', id: 'chromium', bins: ['chromium', 'chromium-browser'], icon: 'chromium' },
    { name: 'Google Chrome', id: 'chrome', bins: ['google-chrome', 'google-chrome-stable'], icon: 'chrome' },
    { name: 'Firefox', id: 'firefox', bins: ['firefox'], icon: 'firefox' },
    { name: 'Brave', id: 'brave', bins: ['brave', 'brave-browser'], icon: 'brave' },
    { name: 'Microsoft Edge', id: 'edge', bins: ['microsoft-edge', 'microsoft-edge-stable'], icon: 'edge' }
  ]

  for (const c of candidates) {
    for (const bin of c.bins) {
      try {
        const path = execSync(`which ${bin} 2>/dev/null`, { encoding: 'utf-8' }).trim()
        if (path) {
          browsers.push({ name: c.name, id: c.id, path, icon: c.icon })
          break
        }
      } catch {}
    }
  }
  return browsers
}

function getProfileDir(browserId: string): string {
  const dir = join(app.getPath('userData'), 'browser-profiles', browserId)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function registerBrowserHandlers(): void {
  ipcMain.handle(IpcChannels.BROWSER_DETECT, async (): Promise<IpcResponse> => {
    try {
      const browsers = detectBrowsers()
      return { success: true, data: browsers }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.BROWSER_LAUNCH, async (_event, config: {
    browserId: string
    proxyAddress?: string
    proxyPort?: number
    url?: string
    incognito?: boolean
    disableWebSecurity?: boolean
    ignoreCertErrors?: boolean
    extraArgs?: string[]
  }): Promise<IpcResponse> => {
    try {
      if (activeBrowser && !activeBrowser.killed) {
        try { activeBrowser.kill() } catch {}
        activeBrowser = null
        activeBrowserInfo = null
      }

      const browsers = detectBrowsers()
      const browser = browsers.find(b => b.id === config.browserId)
      if (!browser) {
        return { success: false, error: `Browser "${config.browserId}" not found on system` }
      }

      const proxyAddr = config.proxyAddress || '127.0.0.1'
      const proxyPort = config.proxyPort || 8080
      const profileDir = getProfileDir(browser.id)
      const startUrl = config.url || 'about:blank'

      const args: string[] = []

      if (browser.id === 'firefox') {
        args.push('-profile', profileDir)
        args.push('-no-remote')
        if (config.incognito) args.push('-private')
        args.push(startUrl)

        // Firefox proxy needs to be set via prefs.js in profile
        const prefsPath = join(profileDir, 'user.js')
        const { writeFileSync } = require('fs')
        writeFileSync(prefsPath, [
          `user_pref("network.proxy.type", 1);`,
          `user_pref("network.proxy.http", "${proxyAddr}");`,
          `user_pref("network.proxy.http_port", ${proxyPort});`,
          `user_pref("network.proxy.ssl", "${proxyAddr}");`,
          `user_pref("network.proxy.ssl_port", ${proxyPort});`,
          `user_pref("network.proxy.no_proxies_on", "");`,
          `user_pref("network.proxy.allow_hijacking_localhost", true);`,
          `user_pref("security.enterprise_roots.enabled", true);`,
          config.ignoreCertErrors ? `user_pref("security.cert_pinning.enforcement_level", 0);` : '',
          config.ignoreCertErrors ? `user_pref("network.stricttransportsecurity.preloadlist", false);` : '',
          config.ignoreCertErrors ? `user_pref("security.mixed_content.block_active_content", false);` : '',
          `user_pref("browser.shell.checkDefaultBrowser", false);`,
          `user_pref("browser.startup.homepage_override.mstone", "ignore");`,
          `user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
          `user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);`,
        ].filter(Boolean).join('\n') + '\n')
      } else {
        // Chromium-based browsers
        args.push(`--proxy-server=http://${proxyAddr}:${proxyPort}`)
        args.push(`--user-data-dir=${profileDir}`)
        args.push('--no-first-run')
        args.push('--no-default-browser-check')
        args.push('--disable-background-networking')
        args.push('--disable-sync')
        args.push('--disable-translate')
        args.push('--metrics-recording-only')
        args.push('--disable-default-apps')
        args.push('--disable-hang-monitor')
        args.push('--disable-prompt-on-repost')
        args.push('--disable-client-side-phishing-detection')
        args.push('--disable-component-update')

        if (config.ignoreCertErrors) {
          args.push('--ignore-certificate-errors')
        }
        if (config.incognito) {
          args.push('--incognito')
        }
        if (config.disableWebSecurity) {
          args.push('--disable-web-security')
        }

        // Trust the HexForge CA if it exists
        if (isCAGenerated()) {
          const caPath = getCACertPath()
          args.push(`--ignore-certificate-errors-spki-list=`)
        }

        if (config.extraArgs) {
          args.push(...config.extraArgs)
        }

        args.push(startUrl)
      }

      activeBrowser = spawn(browser.path, args, {
        detached: true,
        stdio: 'ignore',
        env: { ...process.env }
      })

      activeBrowserInfo = {
        id: browser.id,
        pid: activeBrowser.pid || 0
      }

      activeBrowser.on('exit', () => {
        activeBrowser = null
        activeBrowserInfo = null
      })

      activeBrowser.unref()

      return {
        success: true,
        data: {
          browser: browser.name,
          pid: activeBrowser.pid,
          proxy: `${proxyAddr}:${proxyPort}`,
          profile: profileDir
        }
      }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.BROWSER_CLOSE, async (): Promise<IpcResponse> => {
    try {
      if (activeBrowser && !activeBrowser.killed) {
        activeBrowser.kill()
        activeBrowser = null
        activeBrowserInfo = null
        return { success: true, data: { closed: true } }
      }
      return { success: true, data: { closed: false, message: 'No browser running' } }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.BROWSER_STATUS, async (): Promise<IpcResponse> => {
    try {
      const running = activeBrowser !== null && !activeBrowser.killed
      return {
        success: true,
        data: {
          running,
          browser: activeBrowserInfo?.id || null,
          pid: activeBrowserInfo?.pid || null
        }
      }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })
}
