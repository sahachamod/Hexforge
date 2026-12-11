import { BrowserWindow, session } from 'electron'
import { EventEmitter } from 'events'
import { URL } from 'url'

export interface RenderResult {
  url: string
  finalUrl: string
  html: string
  links: string[]
  forms: FormData[]
  scripts: ScriptInfo[]
  ajaxRequests: AjaxRequest[]
  consoleLogs: string[]
  timings: RenderTimings
  errors: string[]
}

export interface FormData {
  action: string
  method: string
  id: string
  params: { name: string; type: string; value: string }[]
}

export interface ScriptInfo {
  src: string | null
  inline: boolean
  length: number
}

export interface AjaxRequest {
  method: string
  url: string
  type: string
}

export interface RenderTimings {
  navigationStart: number
  domContentLoaded: number
  loadComplete: number
  renderComplete: number
  totalMs: number
}

export interface BrowserRendererConfig {
  maxConcurrency: number
  pageTimeout: number
  waitAfterLoad: number
  viewport: { width: number; height: number }
  userAgent: string
  proxyAddress?: string
  proxyPort?: number
  interceptAjax: boolean
  executeScripts: boolean
  captureDynamicRoutes: boolean
}

const DEFAULT_CONFIG: BrowserRendererConfig = {
  maxConcurrency: 3,
  pageTimeout: 30000,
  waitAfterLoad: 2000,
  viewport: { width: 1920, height: 1080 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  interceptAjax: true,
  executeScripts: true,
  captureDynamicRoutes: true
}

const DOM_EXTRACT_SCRIPT = `
(function() {
  const result = {
    links: [],
    forms: [],
    scripts: [],
    consoleLogs: [],
    errors: []
  };

  // Extract all links from rendered DOM — anchors, areas, link tags, frames
  const linkSources = [
    ...document.querySelectorAll('a[href]'),
    ...document.querySelectorAll('area[href]'),
    ...document.querySelectorAll('link[href]'),
    ...document.querySelectorAll('iframe[src]'),
    ...document.querySelectorAll('frame[src]'),
    ...document.querySelectorAll('img[src]'),
    ...document.querySelectorAll('script[src]'),
    ...document.querySelectorAll('source[src]'),
    ...document.querySelectorAll('video[src]'),
    ...document.querySelectorAll('audio[src]'),
    ...document.querySelectorAll('embed[src]'),
    ...document.querySelectorAll('object[data]')
  ];
  for (const el of linkSources) {
    const href = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('data');
    if (href) result.links.push(href);
  }

  // Extract links from inline event handlers and onclick attributes
  const clickables = document.querySelectorAll('[onclick], [onmousedown], [onmouseup]');
  for (const el of clickables) {
    const handler = el.getAttribute('onclick') || el.getAttribute('onmousedown') || '';
    const urlMatch = handler.match(/(?:location\\.href|window\\.location|location\\.replace|location\\.assign)\\s*[=(]\\s*['"]([^'"]+)['"]/);
    if (urlMatch) result.links.push(urlMatch[1]);
    const openMatch = handler.match(/window\\.open\\s*\\(\\s*['"]([^'"]+)['"]/);
    if (openMatch) result.links.push(openMatch[1]);
  }

  // Extract links from JavaScript router patterns (React Router, Vue Router, Angular)
  const routerLinks = document.querySelectorAll('[data-href], [data-url], [data-link], [ng-href], [routerlink], [to]');
  for (const el of routerLinks) {
    const val = el.getAttribute('data-href') || el.getAttribute('data-url') ||
                el.getAttribute('data-link') || el.getAttribute('ng-href') ||
                el.getAttribute('routerlink') || el.getAttribute('to');
    if (val) result.links.push(val);
  }

  // Extract links from data-* attributes that look like URLs
  const allElements = document.querySelectorAll('*');
  for (const el of allElements) {
    for (const attr of el.attributes) {
      if (attr.name.startsWith('data-') && /^https?:\\/\\//.test(attr.value)) {
        result.links.push(attr.value);
      }
    }
  }

  // Extract forms with full field information from rendered DOM
  const forms = document.querySelectorAll('form');
  for (const form of forms) {
    const formData = {
      action: form.action || window.location.href,
      method: (form.method || 'GET').toUpperCase(),
      id: form.id || '',
      params: []
    };

    const fields = form.querySelectorAll('input, select, textarea, button[name]');
    for (const field of fields) {
      const name = field.getAttribute('name');
      if (name) {
        formData.params.push({
          name: name,
          type: field.getAttribute('type') || field.tagName.toLowerCase(),
          value: field.getAttribute('value') || ''
        });
      }
    }

    // Also find hidden fields injected by JS (CSRF tokens, etc.)
    const hiddenInputs = form.querySelectorAll('input[type="hidden"]');
    for (const h of hiddenInputs) {
      const name = h.getAttribute('name');
      if (name && !formData.params.find(p => p.name === name)) {
        formData.params.push({
          name: name,
          type: 'hidden',
          value: h.getAttribute('value') || ''
        });
      }
    }

    result.forms.push(formData);
  }

  // Extract script information
  const scripts = document.querySelectorAll('script');
  for (const s of scripts) {
    result.scripts.push({
      src: s.src || null,
      inline: !s.src,
      length: s.textContent ? s.textContent.length : 0
    });
  }

  // Extract API endpoints from inline scripts (fetch/axios/XMLHttpRequest patterns)
  const inlineScripts = document.querySelectorAll('script:not([src])');
  for (const s of inlineScripts) {
    const content = s.textContent || '';
    // Match fetch() calls
    const fetchMatches = content.matchAll(/fetch\\s*\\(\\s*['"\`]([^'"\`]+)['"\`]/g);
    for (const m of fetchMatches) result.links.push(m[1]);
    // Match axios calls
    const axiosMatches = content.matchAll(/axios\\s*\\.\\s*(?:get|post|put|patch|delete|head|options)\\s*\\(\\s*['"\`]([^'"\`]+)['"\`]/g);
    for (const m of axiosMatches) result.links.push(m[1]);
    // Match XMLHttpRequest.open
    const xhrMatches = content.matchAll(/\\.open\\s*\\(\\s*['"][^'"]+['"]\\s*,\\s*['"\`]([^'"\`]+)['"\`]/g);
    for (const m of xhrMatches) result.links.push(m[1]);
  }

  // Extract links from CSS (background-image, @import)
  const styleSheets = document.querySelectorAll('style');
  for (const s of styleSheets) {
    const content = s.textContent || '';
    const urlMatches = content.matchAll(/url\\s*\\(\\s*['"]?([^'")]+)['"]?\\s*\\)/g);
    for (const m of urlMatches) result.links.push(m[1]);
  }

  // Deduplicate links
  result.links = [...new Set(result.links)];

  return JSON.stringify(result);
})()
`

export class BrowserRenderer extends EventEmitter {
  private config: BrowserRendererConfig
  private activeWindows = new Set<BrowserWindow>()
  private renderQueue: Array<{ url: string; resolve: (r: RenderResult) => void; reject: (e: Error) => void }> = []
  private processing = 0
  private sessionPartition: string

  constructor(config?: Partial<BrowserRendererConfig>) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.sessionPartition = `persist:hexforge-renderer-${Date.now()}`
  }

  async renderPage(url: string): Promise<RenderResult> {
    return new Promise((resolve, reject) => {
      this.renderQueue.push({ url, resolve, reject })
      this.processQueue()
    })
  }

  async renderPages(urls: string[]): Promise<RenderResult[]> {
    return Promise.all(urls.map(url => this.renderPage(url)))
  }

  private processQueue(): void {
    while (this.processing < this.config.maxConcurrency && this.renderQueue.length > 0) {
      const item = this.renderQueue.shift()!
      this.processing++
      this.executeRender(item.url)
        .then(item.resolve)
        .catch(item.reject)
        .finally(() => {
          this.processing--
          this.processQueue()
        })
    }
  }

  private async executeRender(url: string): Promise<RenderResult> {
    const startTime = Date.now()
    const ajaxRequests: AjaxRequest[] = []
    const consoleLogs: string[] = []
    const errors: string[] = []
    let domContentLoadedTime = 0
    let loadCompleteTime = 0

    const ses = session.fromPartition(this.sessionPartition, { cache: true })

    if (this.config.proxyAddress && this.config.proxyPort) {
      await ses.setProxy({
        proxyRules: `http=${this.config.proxyAddress}:${this.config.proxyPort};https=${this.config.proxyAddress}:${this.config.proxyPort}`
      })
    }

    ses.setCertificateVerifyProc((_request, callback) => {
      callback(0)
    })

    const win = new BrowserWindow({
      width: this.config.viewport.width,
      height: this.config.viewport.height,
      show: false,
      webPreferences: {
        offscreen: true,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        javascript: this.config.executeScripts,
        session: ses,
        images: false
      }
    })

    this.activeWindows.add(win)

    win.webContents.setUserAgent(this.config.userAgent)

    if (this.config.interceptAjax) {
      ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
        if (details.resourceType === 'xhr' || details.resourceType === 'fetch') {
          ajaxRequests.push({
            method: details.method,
            url: details.url,
            type: details.resourceType
          })
          this.emit('ajax', { url, request: details })
        }
        callback({})
      })
    }

    win.webContents.on('console-message', (_event, _level, message) => {
      consoleLogs.push(message)
    })

    try {
      win.webContents.on('dom-ready', () => {
        domContentLoadedTime = Date.now() - startTime
      })

      await win.webContents.loadURL(url, {
        userAgent: this.config.userAgent,
      })
      loadCompleteTime = Date.now() - startTime

      await new Promise(resolve => setTimeout(resolve, this.config.waitAfterLoad))

      if (this.config.captureDynamicRoutes) {
        await this.triggerDynamicContent(win)
      }

      const finalUrl = win.webContents.getURL()
      const html = await win.webContents.executeJavaScript('document.documentElement.outerHTML')
      const domDataRaw = await win.webContents.executeJavaScript(DOM_EXTRACT_SCRIPT)
      const domData = JSON.parse(domDataRaw)

      const resolvedLinks = this.resolveLinks(finalUrl, domData.links)

      const renderCompleteTime = Date.now() - startTime

      const result: RenderResult = {
        url,
        finalUrl,
        html,
        links: resolvedLinks,
        forms: domData.forms,
        scripts: domData.scripts,
        ajaxRequests,
        consoleLogs,
        timings: {
          navigationStart: 0,
          domContentLoaded: domContentLoadedTime,
          loadComplete: loadCompleteTime,
          renderComplete: renderCompleteTime,
          totalMs: renderCompleteTime
        },
        errors
      }

      this.emit('rendered', { url: finalUrl, linksFound: resolvedLinks.length, formsFound: domData.forms.length, ajaxCaptured: ajaxRequests.length })

      return result

    } catch (err: any) {
      errors.push(err.message)
      return {
        url,
        finalUrl: url,
        html: '',
        links: [],
        forms: [],
        scripts: [],
        ajaxRequests,
        consoleLogs,
        timings: {
          navigationStart: 0,
          domContentLoaded: domContentLoadedTime,
          loadComplete: loadCompleteTime,
          renderComplete: Date.now() - startTime,
          totalMs: Date.now() - startTime
        },
        errors
      }
    } finally {
      this.activeWindows.delete(win)
      if (!win.isDestroyed()) win.destroy()
    }
  }

  private async triggerDynamicContent(win: BrowserWindow): Promise<void> {
    try {
      await win.webContents.executeJavaScript(`
        (async function() {
          // Scroll to trigger lazy-loaded content
          const scrollStep = Math.floor(document.body.scrollHeight / 5);
          for (let i = 1; i <= 5; i++) {
            window.scrollTo(0, scrollStep * i);
            await new Promise(r => setTimeout(r, 200));
          }
          window.scrollTo(0, 0);

          // Trigger IntersectionObserver entries
          if (window.IntersectionObserver) {
            const lazyElements = document.querySelectorAll('[loading="lazy"], [data-src], .lazy, .lazyload');
            for (const el of lazyElements) {
              el.scrollIntoView();
              await new Promise(r => setTimeout(r, 100));
            }
          }

          // Click tab-like elements to reveal hidden content
          const tabTriggers = document.querySelectorAll(
            '[role="tab"], [data-toggle="tab"], [data-toggle="pill"], .nav-link, .tab-link'
          );
          for (const tab of Array.from(tabTriggers).slice(0, 10)) {
            try { tab.click(); } catch(e) {}
            await new Promise(r => setTimeout(r, 150));
          }

          // Expand collapsed/accordion content
          const expanders = document.querySelectorAll(
            '[data-toggle="collapse"], [aria-expanded="false"], details:not([open]), .accordion-button.collapsed'
          );
          for (const exp of Array.from(expanders).slice(0, 10)) {
            try {
              if (exp.tagName === 'DETAILS') { exp.setAttribute('open', ''); }
              else { exp.click(); }
            } catch(e) {}
            await new Promise(r => setTimeout(r, 100));
          }

          await new Promise(r => setTimeout(r, 500));
        })()
      `)
    } catch {
      // non-fatal
    }
  }

  private resolveLinks(baseUrl: string, rawLinks: string[]): string[] {
    const resolved = new Set<string>()
    for (const link of rawLinks) {
      if (!link || link.startsWith('javascript:') || link.startsWith('mailto:') ||
          link.startsWith('tel:') || link.startsWith('data:') || link === '#') {
        continue
      }
      try {
        const full = new URL(link, baseUrl).toString().split('#')[0]
        if (full.startsWith('http://') || full.startsWith('https://')) {
          resolved.add(full)
        }
      } catch {
        // skip malformed
      }
    }
    return [...resolved]
  }

  async destroy(): Promise<void> {
    this.renderQueue = []
    for (const win of this.activeWindows) {
      if (!win.isDestroyed()) win.destroy()
    }
    this.activeWindows.clear()
  }

  getStats(): { active: number; queued: number } {
    return { active: this.processing, queued: this.renderQueue.length }
  }
}

let instance: BrowserRenderer | null = null

export function getBrowserRenderer(config?: Partial<BrowserRendererConfig>): BrowserRenderer {
  if (!instance) instance = new BrowserRenderer(config)
  return instance
}

export function destroyBrowserRenderer(): Promise<void> {
  if (instance) {
    const p = instance.destroy()
    instance = null
    return p
  }
  return Promise.resolve()
}
