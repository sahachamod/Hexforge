import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  Play, Square, Globe, Send, Trash2, RotateCw, Wifi, WifiOff,
  Copy, Check, ArrowUp, ArrowDown, Filter, X, Search, Pause,
  ExternalLink, FileJson, ChevronDown, Repeat, Crosshair, ScanLine,
  Paintbrush, MessageSquare, Terminal, Link, Eye, Scissors, Bug
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'
import { IpcChannels } from '../../../shared/types/ipc'

interface ContextMenuState {
  visible: boolean
  x: number
  y: number
  entry: TrafficEntry | null
}

const HIGHLIGHT_COLORS = [
  { name: 'Red', value: 'red', bg: 'bg-red-500/15', text: 'text-red-400', dot: 'bg-red-400' },
  { name: 'Orange', value: 'orange', bg: 'bg-orange-500/15', text: 'text-orange-400', dot: 'bg-orange-400' },
  { name: 'Yellow', value: 'yellow', bg: 'bg-yellow-500/15', text: 'text-yellow-400', dot: 'bg-yellow-400' },
  { name: 'Green', value: 'green', bg: 'bg-emerald-500/15', text: 'text-emerald-400', dot: 'bg-emerald-400' },
  { name: 'Blue', value: 'blue', bg: 'bg-blue-500/15', text: 'text-blue-400', dot: 'bg-blue-400' },
  { name: 'Purple', value: 'purple', bg: 'bg-purple-500/15', text: 'text-purple-400', dot: 'bg-purple-400' },
  { name: 'None', value: '', bg: '', text: 'text-text-muted', dot: 'bg-transparent border border-border' },
]

interface TrafficEntry {
  id: string
  method: string
  url: string
  host: string
  path: string
  scheme: string
  statusCode: number | null
  duration: number | null
  responseLength: number | null
  timestamp: string
  requestHeaders?: Record<string, string>
  requestBody?: string | null
  responseHeaders?: Record<string, string> | null
  responseBody?: string | null
  responseContentType?: string | null
}

function methodColor(m: string): string {
  switch (m) {
    case 'GET': return 'text-emerald-400'
    case 'POST': return 'text-blue-400'
    case 'PUT': return 'text-orange-400'
    case 'DELETE': return 'text-red-400'
    case 'PATCH': return 'text-purple-400'
    case 'OPTIONS': return 'text-yellow-400'
    case 'HEAD': return 'text-cyan-400'
    default: return 'text-text-primary'
  }
}

function statusColor(code: number | null): string {
  if (!code) return 'text-text-muted'
  if (code < 300) return 'text-emerald-400'
  if (code < 400) return 'text-yellow-400'
  if (code < 500) return 'text-orange-400'
  return 'text-red-400'
}

function statusBg(code: number | null): string {
  if (!code) return ''
  if (code < 300) return 'bg-emerald-500/5'
  if (code < 400) return 'bg-yellow-500/5'
  if (code < 500) return 'bg-orange-500/5'
  return 'bg-red-500/5'
}

function formatSize(bytes: number | null): string {
  if (bytes == null) return '-'
  if (bytes > 1048576) return `${(bytes / 1048576).toFixed(1)}M`
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)}K`
  return `${bytes}B`
}

function toHexView(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const lines: string[] = []
  for (let off = 0; off < bytes.length; off += 16) {
    const chunk = bytes.slice(off, off + 16)
    const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(chunk).map(b => (b >= 0x20 && b < 0x7f) ? String.fromCharCode(b) : '.').join('')
    lines.push(`${off.toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  |${ascii}|`)
  }
  return lines.join('\n')
}

function isBinary(text: string): boolean {
  if (!text) return false
  let nonReadable = 0
  const checkLen = Math.min(text.length, 512)
  for (let i = 0; i < checkLen; i++) {
    const c = text.charCodeAt(i)
    // Control chars (except tab, newline, carriage return)
    if (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) { nonReadable++; continue }
    // Unicode replacement character (from invalid bytes)
    if (c === 0xFFFD) { nonReadable++; continue }
    // Control pictures block (U+2400-U+243F) — displayed as ␔ ␋ etc
    if (c >= 0x2400 && c <= 0x243F) { nonReadable++; continue }
    // Null
    if (c === 0) { nonReadable++; continue }
    // Private use / surrogates
    if (c >= 0xD800 && c <= 0xDFFF) { nonReadable++; continue }
    if (c >= 0xE000 && c <= 0xF8FF) { nonReadable++; continue }
    // High ratio of non-ASCII = likely binary
    if (c > 0x7F && c < 0xA0) { nonReadable++; continue }
  }
  // Even 5% non-readable means binary
  return nonReadable / checkLen > 0.05
}

function isContentTypeBinary(ct: string | null | undefined): boolean {
  if (!ct) return false
  const t = ct.toLowerCase()
  return t.includes('octet-stream') || t.includes('protobuf') || t.includes('grpc')
    || t.includes('image/') || t.includes('audio/') || t.includes('video/')
    || t.includes('application/pdf') || t.includes('application/zip')
    || t.includes('application/gzip') || t.includes('font/')
    || t.includes('x-protobuf') || t.includes('binary')
    || t.includes('woff') || t.includes('brotli')
}

function tryPrettyPrint(text: string, contentType?: string | null): { formatted: string; lang: string } {
  if (!text) return { formatted: '', lang: 'text' }
  const ct = (contentType || '').toLowerCase()

  // JSON
  if (ct.includes('json') || (text.trimStart().startsWith('{') || text.trimStart().startsWith('['))) {
    try {
      const parsed = JSON.parse(text)
      return { formatted: JSON.stringify(parsed, null, 2), lang: 'json' }
    } catch {}
  }

  // HTML
  if (ct.includes('html') || text.trimStart().startsWith('<!') || text.trimStart().startsWith('<html')) {
    return { formatted: text, lang: 'html' }
  }

  // XML
  if (ct.includes('xml') || text.trimStart().startsWith('<?xml')) {
    return { formatted: text, lang: 'xml' }
  }

  // CSS
  if (ct.includes('css')) return { formatted: text, lang: 'css' }

  // JS
  if (ct.includes('javascript') || ct.includes('ecmascript')) return { formatted: text, lang: 'js' }

  return { formatted: text, lang: 'text' }
}

function syntaxHighlight(text: string, lang: string): React.ReactNode[] {
  if (lang === 'json') {
    return text.split('\n').map((line, i) => {
      const colored = line
        .replace(/"([^"]+)":/g, '<k>"$1"</k>:')
        .replace(/: "([^"]*)"/g, ': <s>"$1"</s>')
        .replace(/: (\d+\.?\d*)/g, ': <n>$1</n>')
        .replace(/: (true|false|null)/g, ': <b>$1</b>')
      return (
        <div key={i} className="leading-relaxed" dangerouslySetInnerHTML={{ __html:
          colored
            .replace(/<k>/g, '<span class="text-purple-400">')
            .replace(/<\/k>/g, '</span>')
            .replace(/<s>/g, '<span class="text-emerald-400">')
            .replace(/<\/s>/g, '</span>')
            .replace(/<n>/g, '<span class="text-orange-400">')
            .replace(/<\/n>/g, '</span>')
            .replace(/<b>/g, '<span class="text-blue-400">')
            .replace(/<\/b>/g, '</span>')
        }} />
      )
    })
  }
  return [<span key="0">{text}</span>]
}

export function ProxyIntercept() {
  const { proxyStatus, setProxyStatus, setCurrentView, sendToRepeater } = useAppStore()
  const [traffic, setTraffic] = useState<TrafficEntry[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<'request' | 'response' | 'hex'>('request')
  const [browserStatus, setBrowserStatus] = useState<{ running: boolean; browser: string | null }>({ running: false, browser: null })
  const [browsers, setBrowsers] = useState<{ name: string; id: string }[]>([])
  const [launching, setLaunching] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [methodFilter, setMethodFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [showFilters, setShowFilters] = useState(false)
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState>({ visible: false, x: 0, y: 0, entry: null })
  const [highlights, setHighlights] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [showColorPicker, setShowColorPicker] = useState(false)
  const ctxRef = useRef<HTMLDivElement>(null)

  const selected = traffic.find(t => t.id === selectedId) || null

  // Detect browsers
  useEffect(() => {
    window.omega.browser.detect().then((r: any) => {
      if (r.success) setBrowsers(r.data || [])
    })
    window.omega.browser.status().then((r: any) => {
      if (r.success) setBrowserStatus(r.data)
    })
  }, [])

  // Listen for all proxy traffic (passthrough, no intercept hold)
  useEffect(() => {
    const unsub = window.omega.on(IpcChannels.EVENT_PROXY_REQUEST, (data: unknown) => {
      if (paused) return
      const entry = data as TrafficEntry
      if (!entry.host) {
        try {
          const u = new URL(entry.url)
          entry.host = u.host
          entry.path = u.pathname + u.search
        } catch {}
      }
      setTraffic(prev => [entry, ...prev].slice(0, 5000))
    })
    return unsub
  }, [paused])

  // Also load existing history from DB on mount
  useEffect(() => {
    window.omega.history.list({ limit: 200 }).then((r: any) => {
      if (r.success && r.data) {
        setTraffic(r.data.map((tx: any) => ({
          id: tx.id,
          method: tx.method,
          url: tx.url,
          host: tx.host,
          path: tx.path,
          scheme: tx.scheme,
          statusCode: tx.responseStatusCode,
          duration: tx.duration,
          responseLength: tx.responseLength,
          timestamp: tx.timestamp,
          requestHeaders: tx.requestHeaders,
          requestBody: tx.requestBody,
          responseHeaders: tx.responseHeaders,
          responseBody: tx.responseBody,
          responseContentType: tx.responseContentType
        })))
      }
    })
  }, [])

  const startProxyAndBrowser = async (browserId?: string) => {
    setLaunching(true)
    try {
      if (!proxyStatus.running) {
        const r = await window.omega.proxy.start()
        if (r.success) setProxyStatus({ ...proxyStatus, running: true })
      }
      // Keep intercept OFF so traffic flows through
      await window.omega.proxy.toggleIntercept(false)

      const bid = browserId || browsers[0]?.id
      if (bid) {
        const lr = await window.omega.browser.launch({
          browserId: bid,
          proxyAddress: '127.0.0.1',
          proxyPort: proxyStatus.port || 8080,
          ignoreCertErrors: true,
          url: 'https://www.google.com'
        })
        if (lr.success) setBrowserStatus({ running: true, browser: bid })
      }
    } finally {
      setLaunching(false)
    }
  }

  const toggleProxy = async () => {
    if (proxyStatus.running) {
      const r = await window.omega.proxy.stop()
      if (r.success) setProxyStatus({ ...proxyStatus, running: false })
    } else {
      const r = await window.omega.proxy.start()
      if (r.success) setProxyStatus({ ...proxyStatus, running: true })
    }
  }

  const closeBrowser = async () => {
    await window.omega.browser.close()
    setBrowserStatus({ running: false, browser: null })
  }

  const handleSendToRepeater = (entry: TrafficEntry) => {
    sendToRepeater({
      method: entry.method,
      url: entry.url,
      headers: entry.requestHeaders || {},
      body: entry.requestBody || null
    })
    setCurrentView('repeater')
  }

  const copyUrl = (url: string, id: string) => {
    navigator.clipboard.writeText(url)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  // --- Context menu ---
  const openContextMenu = (e: React.MouseEvent, entry: TrafficEntry) => {
    e.preventDefault()
    e.stopPropagation()
    const x = Math.min(e.clientX, window.innerWidth - 260)
    const y = Math.min(e.clientY, window.innerHeight - 420)
    setCtxMenu({ visible: true, x, y, entry })
    setShowColorPicker(false)
  }

  const closeContextMenu = () => {
    setCtxMenu({ visible: false, x: 0, y: 0, entry: null })
    setShowColorPicker(false)
  }

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) closeContextMenu()
    }
    if (ctxMenu.visible) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ctxMenu.visible])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') closeContextMenu() }
    if (ctxMenu.visible) document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [ctxMenu.visible])

  const ctxSendToRepeater = () => {
    if (ctxMenu.entry) handleSendToRepeater(ctxMenu.entry)
    closeContextMenu()
  }

  const ctxSendToIntruder = () => {
    if (ctxMenu.entry) {
      setCurrentView('intruder')
    }
    closeContextMenu()
  }

  const ctxSendToScanner = () => {
    if (ctxMenu.entry) {
      // Active scan this URL
      window.omega.scanner?.activeScan?.({ url: ctxMenu.entry.url }).catch(() => {})
      setCurrentView('scanner')
    }
    closeContextMenu()
  }

  const ctxCopyUrl = () => {
    if (ctxMenu.entry) navigator.clipboard.writeText(ctxMenu.entry.url)
    closeContextMenu()
  }

  const ctxCopyRequest = () => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    const e = ctxMenu.entry
    const hdrs = e.requestHeaders ? Object.entries(e.requestHeaders).map(([k, v]) => `${k}: ${v}`).join('\r\n') : ''
    const raw = `${e.method} ${e.path || '/'} HTTP/1.1\r\nHost: ${e.host}\r\n${hdrs}\r\n\r\n${e.requestBody || ''}`
    navigator.clipboard.writeText(raw)
    closeContextMenu()
  }

  const ctxCopyResponse = () => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    const e = ctxMenu.entry
    const hdrs = e.responseHeaders ? Object.entries(e.responseHeaders).map(([k, v]) => `${k}: ${v}`).join('\r\n') : ''
    const raw = `HTTP/1.1 ${e.statusCode || '...'}\r\n${hdrs}\r\n\r\n${e.responseBody || ''}`
    navigator.clipboard.writeText(raw)
    closeContextMenu()
  }

  const ctxCopyAsCurl = () => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    const e = ctxMenu.entry
    let cmd = `curl -X ${e.method} '${e.url}'`
    if (e.requestHeaders) {
      for (const [k, v] of Object.entries(e.requestHeaders)) {
        if (k.toLowerCase() === 'host') continue
        cmd += ` \\\n  -H '${k}: ${v}'`
      }
    }
    if (e.requestBody) {
      cmd += ` \\\n  --data-raw '${e.requestBody.replace(/'/g, "'\\''")}'`
    }
    navigator.clipboard.writeText(cmd)
    closeContextMenu()
  }

  const ctxHighlight = (color: string) => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    setHighlights(prev => {
      const next = { ...prev }
      if (color) next[ctxMenu.entry!.id] = color
      else delete next[ctxMenu.entry!.id]
      return next
    })
    closeContextMenu()
  }

  const ctxAddNote = () => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    setEditingNote(ctxMenu.entry.id)
    setNoteText(notes[ctxMenu.entry.id] || '')
    closeContextMenu()
  }

  const ctxDeleteRequest = () => {
    if (!ctxMenu.entry) { closeContextMenu(); return }
    const id = ctxMenu.entry.id
    setTraffic(prev => prev.filter(t => t.id !== id))
    if (selectedId === id) setSelectedId(null)
    closeContextMenu()
  }

  const ctxOpenInBrowser = () => {
    if (ctxMenu.entry) window.open(ctxMenu.entry.url, '_blank')
    closeContextMenu()
  }

  const highlightBg = (id: string): string => {
    const c = highlights[id]
    if (!c) return ''
    return HIGHLIGHT_COLORS.find(h => h.value === c)?.bg || ''
  }

  const loadFullDetails = async (id: string) => {
    if (selectedId === id) { setSelectedId(null); return }
    setSelectedId(id)
    // Load full request/response from DB
    try {
      const r = await window.omega.history.get(id)
      if (r.success && r.data) {
        const tx = r.data as any
        setTraffic(prev => prev.map(t => t.id === id ? {
          ...t,
          requestHeaders: typeof tx.requestHeaders === 'string' ? JSON.parse(tx.requestHeaders) : tx.requestHeaders,
          requestBody: tx.requestBody || tx.request_body,
          responseHeaders: typeof tx.responseHeaders === 'string' ? JSON.parse(tx.responseHeaders) : tx.responseHeaders,
          responseBody: tx.responseBody || tx.response_body,
          responseContentType: tx.responseContentType || tx.response_content_type
        } : t))
      }
    } catch {}
  }

  // Filter traffic
  const filtered = traffic.filter(t => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      if (!t.url.toLowerCase().includes(q) && !t.host.toLowerCase().includes(q) && !t.method.toLowerCase().includes(q)) return false
    }
    if (methodFilter && t.method !== methodFilter) return false
    if (statusFilter) {
      const s = t.statusCode
      if (statusFilter === '2xx' && (!s || s < 200 || s >= 300)) return false
      if (statusFilter === '3xx' && (!s || s < 300 || s >= 400)) return false
      if (statusFilter === '4xx' && (!s || s < 400 || s >= 500)) return false
      if (statusFilter === '5xx' && (!s || s < 500 || s >= 600)) return false
    }
    return true
  })

  const activeFilters = [methodFilter, statusFilter, searchQuery].filter(Boolean).length

  const reqHeadersText = selected?.requestHeaders
    ? Object.entries(selected.requestHeaders).map(([k, v]) => `${k}: ${v}`).join('\n')
    : ''
  const resHeadersText = selected?.responseHeaders
    ? Object.entries(selected.responseHeaders).map(([k, v]) => `${k}: ${v}`).join('\n')
    : ''

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-1.5 sm:py-2 border-b border-border bg-surface-1">
        <h1 className="text-xs font-semibold text-text-primary uppercase tracking-wider hidden sm:block">Proxy</h1>
        <div className="w-px h-4 bg-border mx-0.5 hidden sm:block" />

        <button
          onClick={toggleProxy}
          className={cn(
            'flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded text-xs font-medium transition-colors shrink-0',
            proxyStatus.running
              ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
              : 'bg-surface-2 text-text-muted hover:bg-surface-3'
          )}
        >
          {proxyStatus.running ? (
            <><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> <span className="hidden xs:inline">Running</span></>
          ) : (
            <><Play size={11} /> Start</>
          )}
        </button>

        {/* Browser connect */}
        {!browserStatus.running ? (
          <button
            onClick={() => startProxyAndBrowser()}
            disabled={launching || browsers.length === 0}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded text-xs font-medium bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors disabled:opacity-40 shrink-0"
          >
            {launching ? <RotateCw size={11} className="animate-spin" /> : <Globe size={11} />}
            <span className="hidden sm:inline">{launching ? 'Launching...' : 'Open Browser'}</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/10 text-xs text-emerald-400">
              <Wifi size={11} />
              <span className="hidden sm:inline">{browserStatus.browser}</span>
            </span>
            <button
              onClick={closeBrowser}
              className="p-1 rounded text-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors"
              title="Close browser"
            >
              <WifiOff size={12} />
            </button>
          </div>
        )}

        <div className="w-px h-4 bg-border hidden sm:block" />

        {/* Pause capture */}
        <button
          onClick={() => setPaused(!paused)}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors shrink-0',
            paused ? 'bg-orange-500/15 text-orange-400' : 'text-text-muted hover:text-text-secondary hover:bg-surface-2'
          )}
        >
          {paused ? <Play size={11} /> : <Pause size={11} />}
          <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
        </button>

        {/* Search */}
        <div className="flex-1 min-w-[100px] flex items-center">
          <div className="relative w-full max-w-xs ml-1 sm:ml-2">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filter..."
              className="w-full pl-7 pr-7 py-1 bg-surface-2 rounded text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-accent/50"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary">
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Filter toggles */}
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors shrink-0',
            activeFilters > 0 ? 'bg-accent/15 text-accent' : 'text-text-muted hover:text-text-secondary hover:bg-surface-2'
          )}
        >
          <Filter size={11} />
          {activeFilters > 0 && <span className="bg-accent text-white text-2xs px-1 rounded-full">{activeFilters}</span>}
        </button>

        <div className="w-px h-4 bg-border hidden sm:block" />
        <span className="text-2xs text-text-muted font-mono hidden md:inline">{proxyStatus.address}:{proxyStatus.port}</span>
        <span className="text-2xs font-mono text-text-muted shrink-0">{filtered.length} req</span>

        {traffic.length > 0 && (
          <button
            onClick={() => { setTraffic([]); setSelectedId(null) }}
            className="p-1 rounded text-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
            title="Clear all"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>

      {/* Filter bar */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3 px-2 sm:px-4 py-1.5 border-b border-border bg-surface-2">
          <span className="text-2xs text-text-muted">Method:</span>
          {['', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH'].map(m => (
            <button
              key={m}
              onClick={() => setMethodFilter(m)}
              className={cn(
                'px-1.5 sm:px-2 py-0.5 rounded text-2xs font-medium transition-colors',
                methodFilter === m ? 'bg-accent text-white' : 'text-text-muted hover:bg-surface-3'
              )}
            >
              {m || 'All'}
            </button>
          ))}
          <div className="w-px h-3 bg-border" />
          <span className="text-2xs text-text-muted">Status:</span>
          {['', '2xx', '3xx', '4xx', '5xx'].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'px-1.5 sm:px-2 py-0.5 rounded text-2xs font-medium transition-colors',
                statusFilter === s ? 'bg-accent text-white' : 'text-text-muted hover:bg-surface-3'
              )}
            >
              {s || 'All'}
            </button>
          ))}
          {activeFilters > 0 && (
            <button
              onClick={() => { setMethodFilter(''); setStatusFilter(''); setSearchQuery('') }}
              className="text-2xs text-red-400 hover:text-red-300 ml-auto"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Main content */}
      {!proxyStatus.running && traffic.length === 0 ? (
        /* Empty state */
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="text-center max-w-md w-full">
            <div className="w-16 sm:w-20 h-16 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-500/20 to-accent/20 flex items-center justify-center mx-auto mb-4 sm:mb-5">
              <Globe size={32} className="text-blue-400 sm:hidden" />
              <Globe size={36} className="text-blue-400 hidden sm:block" />
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-text-primary mb-2">Start Capturing Traffic</h2>
            <p className="text-xs text-text-secondary mb-4 sm:mb-5 leading-relaxed px-2">
              Click <strong>Open Browser</strong> to launch a browser pre-configured with HexForge's proxy.
              All HTTP/HTTPS traffic will be captured and displayed here in real-time.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3">
              {browsers.length > 0 && (
                <button
                  onClick={() => startProxyAndBrowser()}
                  disabled={launching}
                  className="flex items-center gap-2 px-5 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-medium transition-colors shadow-lg shadow-blue-500/25"
                >
                  {launching ? <RotateCw size={14} className="animate-spin" /> : <Globe size={14} />}
                  Open Browser & Start Capturing
                </button>
              )}
              <button
                onClick={toggleProxy}
                className="px-4 py-2.5 bg-surface-2 hover:bg-surface-3 text-text-secondary rounded-lg text-xs font-medium transition-colors"
              >
                Start Proxy Only
              </button>
            </div>
            {browsers.length > 1 && (
              <div className="mt-4 flex items-center justify-center gap-3">
                <span className="text-2xs text-text-muted">Choose browser:</span>
                {browsers.map(b => (
                  <button
                    key={b.id}
                    onClick={() => startProxyAndBrowser(b.id)}
                    className="text-2xs text-blue-400 hover:text-blue-300 hover:underline transition-colors"
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Traffic table + detail panel */
        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden relative">
          {/* Table */}
          <div className={cn(
            'flex flex-col overflow-hidden transition-all',
            selectedId ? 'sm:w-1/2 lg:w-3/5 sm:border-r border-border h-1/2 sm:h-auto' : 'flex-1'
          )}>
            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs table-fixed">
                <thead className="sticky top-0 bg-surface-2 z-10">
                  <tr className="border-b border-border">
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-8">#</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-[52px] sm:w-14">Method</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-10 sm:w-12">Status</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-[20%] sm:w-auto">Host</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted">Path</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-14 hidden md:table-cell">Size</th>
                    <th className="text-left px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-14 hidden lg:table-cell">Time</th>
                    <th className="text-center px-1.5 sm:px-2 py-1.5 font-medium text-text-muted w-12 sm:w-16">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry, i) => (
                    <tr
                      key={entry.id}
                      onClick={() => loadFullDetails(entry.id)}
                      onContextMenu={(e) => openContextMenu(e, entry)}
                      className={cn(
                        'border-b border-border/30 cursor-pointer transition-colors group',
                        selectedId === entry.id ? 'bg-accent/10 border-accent/20' : 'hover:bg-surface-2',
                        highlightBg(entry.id) || statusBg(entry.statusCode)
                      )}
                    >
                      <td className="px-1.5 sm:px-2 py-1 font-mono text-text-muted text-2xs">
                        <span className="flex items-center gap-1">
                          {highlights[entry.id] && (
                            <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', HIGHLIGHT_COLORS.find(c => c.value === highlights[entry.id])?.dot)} />
                          )}
                          {filtered.length - i}
                        </span>
                      </td>
                      <td className={cn('px-1.5 sm:px-2 py-1 font-mono font-bold text-2xs', methodColor(entry.method))}>{entry.method}</td>
                      <td className={cn('px-1.5 sm:px-2 py-1 font-mono font-bold text-2xs', statusColor(entry.statusCode))}>{entry.statusCode || '...'}</td>
                      <td className="px-1.5 sm:px-2 py-1 font-mono text-text-secondary text-2xs overflow-hidden text-ellipsis whitespace-nowrap">{entry.host}</td>
                      <td className="px-1.5 sm:px-2 py-1 font-mono text-text-primary text-2xs overflow-hidden text-ellipsis whitespace-nowrap" title={entry.path}>
                        <span className="flex items-center gap-1 overflow-hidden">
                          <span className="truncate">{entry.path || '/'}</span>
                          {notes[entry.id] && (
                            <span title={notes[entry.id]} className="text-yellow-400 flex-shrink-0"><MessageSquare size={9} /></span>
                          )}
                        </span>
                      </td>
                      <td className="px-1.5 sm:px-2 py-1 font-mono text-text-muted text-2xs hidden md:table-cell">{formatSize(entry.responseLength)}</td>
                      <td className="px-1.5 sm:px-2 py-1 font-mono text-text-muted text-2xs hidden lg:table-cell">{entry.duration != null ? `${entry.duration}ms` : '-'}</td>
                      <td className="px-1.5 sm:px-2 py-1">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleSendToRepeater(entry) }}
                            className="p-0.5 rounded hover:bg-accent/20 text-text-muted hover:text-accent transition-colors"
                            title="Send to Repeater"
                          >
                            <Send size={11} />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); copyUrl(entry.url, entry.id) }}
                            className="p-0.5 rounded hover:bg-surface-3 text-text-muted hover:text-text-primary transition-colors hidden sm:block"
                            title="Copy URL"
                          >
                            {copiedId === entry.id ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && traffic.length > 0 && (
                    <tr>
                      <td colSpan={8} className="text-center py-12 text-text-muted text-xs">
                        No requests match the current filters.
                      </td>
                    </tr>
                  )}
                  {traffic.length === 0 && proxyStatus.running && (
                    <tr>
                      <td colSpan={8} className="text-center py-12">
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center animate-pulse">
                            <Globe size={16} className="text-blue-400" />
                          </div>
                          <span className="text-text-muted text-xs">Waiting for traffic...</span>
                          {!browserStatus.running && browsers.length > 0 && (
                            <button
                              onClick={() => startProxyAndBrowser()}
                              className="mt-1 text-2xs text-blue-400 hover:text-blue-300 hover:underline"
                            >
                              Open Browser to start capturing
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail panel */}
          {selectedId && selected && (
            <div className="sm:w-1/2 lg:w-2/5 h-1/2 sm:h-auto border-t sm:border-t-0 border-border flex flex-col overflow-hidden">
              {/* Detail header */}
              <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 border-b border-border bg-surface-2 min-w-0">
                <span className={cn('font-mono font-bold text-xs shrink-0', methodColor(selected.method))}>{selected.method}</span>
                <span className="font-mono text-xs text-text-primary truncate flex-1 min-w-0">{selected.url}</span>
                <button
                  onClick={() => handleSendToRepeater(selected)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-accent/15 text-accent text-2xs font-medium hover:bg-accent/25 transition-colors"
                >
                  <Send size={10} /> Repeater
                </button>
                <button
                  onClick={() => setSelectedId(null)}
                  className="p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-3 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Detail tabs */}
              <div className="flex items-center border-b border-border bg-surface-1">
                {(['request', 'response', 'hex'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setDetailTab(tab)}
                    className={cn(
                      'px-4 py-1.5 text-xs font-medium border-b-2 transition-colors capitalize',
                      detailTab === tab
                        ? 'border-accent text-accent'
                        : 'border-transparent text-text-muted hover:text-text-secondary'
                    )}
                  >
                    {tab}
                  </button>
                ))}
                {selected.statusCode && (
                  <span className={cn('ml-auto mr-3 text-xs font-mono font-bold', statusColor(selected.statusCode))}>
                    {selected.statusCode}
                  </span>
                )}
              </div>

              {/* Detail content */}
              <div className="flex-1 overflow-auto bg-surface-0">
                {detailTab === 'request' && (
                  <div className="p-2 sm:p-3 font-mono text-xs leading-relaxed">
                    <div className="text-accent font-bold mb-2 break-all">
                      {selected.method} {(() => { try { const u = new URL(selected.url); return u.pathname + u.search } catch { return selected.url } })()} HTTP/1.1
                    </div>
                    <div className="text-text-secondary whitespace-pre-wrap mb-3 break-all">
                      Host: {selected.host}
                      {reqHeadersText && '\n' + reqHeadersText}
                    </div>
                    {selected.requestBody && (() => {
                      const bodyBinary = isBinary(selected.requestBody) || isContentTypeBinary(
                        selected.requestHeaders?.['content-type'] || selected.requestHeaders?.['Content-Type']
                      )
                      if (bodyBinary) {
                        return (
                          <>
                            <div className="border-t border-border/50 my-2" />
                            <div className="flex items-center gap-2 mb-2">
                              <span className="text-2xs text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded font-medium">BINARY</span>
                              <span className="text-2xs text-text-muted">{selected.requestBody.length} bytes</span>
                            </div>
                            <pre className="font-mono text-2xs text-text-secondary leading-relaxed">
                              {toHexView(selected.requestBody.slice(0, 10000))}
                            </pre>
                          </>
                        )
                      }
                      const { formatted, lang } = tryPrettyPrint(
                        selected.requestBody,
                        selected.requestHeaders?.['content-type'] || selected.requestHeaders?.['Content-Type']
                      )
                      return (
                        <>
                          <div className="border-t border-border/50 my-2" />
                          {lang !== 'text' && (
                            <span className="text-2xs text-accent bg-accent/10 px-1.5 py-0.5 rounded font-medium mb-2 inline-block">{lang.toUpperCase()}</span>
                          )}
                          <div className="text-text-primary whitespace-pre-wrap break-all">
                            {lang === 'json' ? syntaxHighlight(formatted, lang) : formatted}
                          </div>
                        </>
                      )
                    })()}
                    {!reqHeadersText && !selected.requestBody && (
                      <div className="text-text-muted italic">Click to load full request details from database</div>
                    )}
                  </div>
                )}
                {detailTab === 'response' && (
                  <div className="p-2 sm:p-3 font-mono text-xs leading-relaxed">
                    {selected.statusCode ? (
                      <>
                        <div className={cn('font-bold mb-2', statusColor(selected.statusCode))}>
                          HTTP/1.1 {selected.statusCode}
                        </div>
                        {resHeadersText && (
                          <div className="text-text-secondary whitespace-pre-wrap mb-3 break-all">{resHeadersText}</div>
                        )}
                        {selected.responseBody && (() => {
                          const bodyBinary = isBinary(selected.responseBody) || isContentTypeBinary(selected.responseContentType)
                          if (bodyBinary) {
                            return (
                              <>
                                <div className="border-t border-border/50 my-2" />
                                <div className="flex items-center gap-2 mb-2">
                                  <span className="text-2xs text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded font-medium">BINARY</span>
                                  <span className="text-2xs text-text-muted">{selected.responseContentType || 'unknown type'}</span>
                                  <span className="text-2xs text-text-muted">{selected.responseBody.length} bytes</span>
                                </div>
                                <pre className="font-mono text-2xs text-text-secondary leading-relaxed overflow-x-auto">
                                  {toHexView(selected.responseBody.slice(0, 10000))}
                                </pre>
                                {selected.responseBody.length > 10000 && (
                                  <div className="text-2xs text-text-muted mt-1 italic">Showing first 10KB of {formatSize(selected.responseBody.length)}</div>
                                )}
                              </>
                            )
                          }
                          const body = selected.responseBody.length > 50000 ? selected.responseBody.slice(0, 50000) : selected.responseBody
                          const { formatted, lang } = tryPrettyPrint(body, selected.responseContentType)
                          return (
                            <>
                              <div className="border-t border-border/50 my-2" />
                              <div className="flex items-center gap-2 mb-2">
                                {lang !== 'text' && (
                                  <span className="text-2xs text-accent bg-accent/10 px-1.5 py-0.5 rounded font-medium">{lang.toUpperCase()}</span>
                                )}
                                {selected.responseContentType && (
                                  <span className="text-2xs text-text-muted">{selected.responseContentType}</span>
                                )}
                              </div>
                              <div className="text-text-primary whitespace-pre-wrap break-all">
                                {lang === 'json' ? syntaxHighlight(formatted, lang) : formatted}
                              </div>
                              {selected.responseBody.length > 50000 && (
                                <div className="text-2xs text-text-muted mt-2 italic">Truncated at 50KB — switch to Hex tab for full view</div>
                              )}
                            </>
                          )
                        })()}
                        {!resHeadersText && !selected.responseBody && (
                          <div className="text-text-muted italic mt-2">Response body not stored or still loading</div>
                        )}
                      </>
                    ) : (
                      <div className="text-text-muted italic">No response received yet</div>
                    )}
                  </div>
                )}
                {detailTab === 'hex' && (
                  <div className="p-2 sm:p-3">
                    {(reqHeadersText || selected.requestBody) && (
                      <>
                        <div className="text-2xs text-accent font-bold mb-1 font-mono">REQUEST</div>
                        <pre className="font-mono text-2xs text-text-secondary mb-4 leading-relaxed overflow-x-auto">
                          {toHexView(`${selected.method} ${selected.url} HTTP/1.1\r\nHost: ${selected.host}\r\n${reqHeadersText}\r\n\r\n${selected.requestBody || ''}`.slice(0, 10000))}
                        </pre>
                      </>
                    )}
                    {selected.responseBody && (
                      <>
                        <div className="text-2xs text-emerald-400 font-bold mb-1 font-mono">RESPONSE</div>
                        <pre className="font-mono text-2xs text-text-secondary leading-relaxed overflow-x-auto">
                          {toHexView(selected.responseBody.slice(0, 10000))}
                        </pre>
                        {selected.responseBody.length > 10000 && (
                          <div className="text-2xs text-text-muted mt-1 italic">Showing first 10KB of {formatSize(selected.responseBody.length)}</div>
                        )}
                      </>
                    )}
                    {!reqHeadersText && !selected.requestBody && !selected.responseBody && (
                      <div className="text-text-muted italic text-xs">No data to display</div>
                    )}
                  </div>
                )}
              </div>

              {/* Detail footer */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-2 sm:px-3 py-1 border-t border-border bg-surface-1 text-2xs text-text-muted font-mono min-w-0">
                <span className="truncate max-w-[140px]">{selected.host}</span>
                {selected.duration != null && <span>{selected.duration}ms</span>}
                {selected.responseLength != null && <span>{formatSize(selected.responseLength)}</span>}
                {selected.responseContentType && <span className="hidden sm:inline truncate max-w-[120px]">{selected.responseContentType}</span>}
                <span className="ml-auto">{new Date(selected.timestamp).toLocaleTimeString()}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Right-click context menu (Burp Suite style) */}
      {ctxMenu.visible && ctxMenu.entry && (
        <div
          ref={ctxRef}
          className="fixed z-50 min-w-[240px] bg-surface-2 border border-border rounded-lg shadow-2xl shadow-black/40 py-1 select-none"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
        >
          {/* Send to... group */}
          <div className="px-1.5 py-0.5">
            <span className="text-2xs text-text-muted font-medium uppercase tracking-wider px-2">Send to</span>
          </div>
          <button onClick={ctxSendToRepeater} className="ctx-item">
            <Repeat size={13} className="text-blue-400" />
            <span>Send to Repeater</span>
            <span className="ml-auto text-2xs text-text-muted">Ctrl+R</span>
          </button>
          <button onClick={ctxSendToIntruder} className="ctx-item">
            <Crosshair size={13} className="text-orange-400" />
            <span>Send to Intruder</span>
            <span className="ml-auto text-2xs text-text-muted">Ctrl+I</span>
          </button>
          <button onClick={ctxSendToScanner} className="ctx-item">
            <ScanLine size={13} className="text-red-400" />
            <span>Do active scan</span>
          </button>

          <div className="border-t border-border/50 my-1" />

          {/* Copy group */}
          <div className="px-1.5 py-0.5">
            <span className="text-2xs text-text-muted font-medium uppercase tracking-wider px-2">Copy</span>
          </div>
          <button onClick={ctxCopyUrl} className="ctx-item">
            <Link size={13} />
            <span>Copy URL</span>
          </button>
          <button onClick={ctxCopyRequest} className="ctx-item">
            <ArrowUp size={13} />
            <span>Copy request</span>
          </button>
          <button onClick={ctxCopyResponse} className="ctx-item">
            <ArrowDown size={13} />
            <span>Copy response</span>
          </button>
          <button onClick={ctxCopyAsCurl} className="ctx-item">
            <Terminal size={13} className="text-emerald-400" />
            <span>Copy as cURL command</span>
          </button>

          <div className="border-t border-border/50 my-1" />

          {/* Annotate group */}
          <div className="relative">
            <button
              onClick={() => setShowColorPicker(!showColorPicker)}
              className="ctx-item"
            >
              <Paintbrush size={13} className={highlights[ctxMenu.entry.id] ? HIGHLIGHT_COLORS.find(c => c.value === highlights[ctxMenu.entry.id])?.text || 'text-text-muted' : 'text-text-muted'} />
              <span>Highlight</span>
              <ChevronDown size={11} className="ml-auto text-text-muted" />
            </button>
            {showColorPicker && (
              <div className="px-3 py-1.5 flex items-center gap-1.5">
                {HIGHLIGHT_COLORS.map(c => (
                  <button
                    key={c.value}
                    onClick={() => ctxHighlight(c.value)}
                    className={cn(
                      'w-5 h-5 rounded-full transition-all hover:scale-125',
                      c.dot,
                      highlights[ctxMenu.entry!.id] === c.value && 'ring-2 ring-white/50 ring-offset-1 ring-offset-surface-2'
                    )}
                    title={c.name}
                  />
                ))}
              </div>
            )}
          </div>
          <button onClick={ctxAddNote} className="ctx-item">
            <MessageSquare size={13} className={notes[ctxMenu.entry.id] ? 'text-yellow-400' : ''} />
            <span>{notes[ctxMenu.entry.id] ? 'Edit note' : 'Add note'}</span>
          </button>

          <div className="border-t border-border/50 my-1" />

          {/* Actions */}
          <button onClick={ctxOpenInBrowser} className="ctx-item">
            <ExternalLink size={13} />
            <span>Open in browser</span>
          </button>
          <button onClick={ctxDeleteRequest} className="ctx-item text-red-400 hover:!bg-red-500/10">
            <Trash2 size={13} />
            <span>Delete item</span>
            <span className="ml-auto text-2xs">Del</span>
          </button>

          {/* Request info footer */}
          <div className="border-t border-border/50 mt-1 px-3 py-1.5">
            <div className="font-mono text-2xs text-text-muted truncate">
              <span className={methodColor(ctxMenu.entry.method)}>{ctxMenu.entry.method}</span>{' '}
              {ctxMenu.entry.host}{ctxMenu.entry.path?.substring(0, 40)}
            </div>
          </div>
        </div>
      )}

      {/* Note editor modal */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setEditingNote(null)}>
          <div
            className="bg-surface-2 border border-border rounded-lg shadow-2xl w-full max-w-sm sm:max-w-md p-3 sm:p-4"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
              <MessageSquare size={14} className="text-yellow-400" />
              {notes[editingNote] ? 'Edit Note' : 'Add Note'}
            </h3>
            <textarea
              autoFocus
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="Add a note to this request..."
              className="w-full h-24 bg-surface-0 border border-border rounded px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-accent/50 resize-none"
            />
            <div className="flex items-center justify-end gap-2 mt-3">
              {notes[editingNote] && (
                <button
                  onClick={() => {
                    setNotes(prev => { const next = { ...prev }; delete next[editingNote!]; return next })
                    setEditingNote(null)
                  }}
                  className="px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 rounded transition-colors"
                >
                  Remove note
                </button>
              )}
              <div className="flex-1" />
              <button
                onClick={() => setEditingNote(null)}
                className="px-3 py-1.5 text-xs text-text-muted hover:bg-surface-3 rounded transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (noteText.trim()) setNotes(prev => ({ ...prev, [editingNote!]: noteText.trim() }))
                  else setNotes(prev => { const next = { ...prev }; delete next[editingNote!]; return next })
                  setEditingNote(null)
                }}
                className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .ctx-item {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 5px 12px;
          font-size: 12px;
          color: var(--text-secondary, #ccc);
          transition: background-color 0.1s;
          text-align: left;
          border: none;
          background: none;
          cursor: pointer;
        }
        .ctx-item:hover {
          background-color: var(--accent, #3b82f6);
          color: white;
        }
        .ctx-item:hover .text-text-muted {
          color: rgba(255,255,255,0.6);
        }
      `}</style>
    </div>
  )
}
