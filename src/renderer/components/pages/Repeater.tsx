import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { Plus, Send, X, Clock, Copy, Check, ChevronLeft, ChevronRight, ToggleLeft, ToggleRight, Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { ResizablePanel } from '../ui/ResizablePanel'
import { useAppStore } from '../../stores/app-store'

interface RepeaterResponse {
  statusCode: number
  statusText: string
  headers: string
  body: string
  duration: number
  size: number
}

interface HistoryEntry {
  raw: string
  target: string
  response: RepeaterResponse | null
  error?: string
  timestamp: number
}

interface RepeaterTab {
  id: string
  name: string
  target: string
  raw: string
  response: RepeaterResponse | null
  error?: string
  sending: boolean
  followRedirects: boolean
  history: HistoryEntry[]
  historyIndex: number
}

type RequestView = 'raw' | 'pretty' | 'hex' | 'params'
type ResponseView = 'pretty' | 'raw' | 'headers' | 'hex'

const METHOD_COLORS: Record<string, string> = {
  GET: 'text-green-400',
  POST: 'text-blue-400',
  PUT: 'text-orange-400',
  DELETE: 'text-red-400',
  PATCH: 'text-purple-400',
  HEAD: 'text-cyan-400',
  OPTIONS: 'text-yellow-400',
  TRACE: 'text-pink-400'
}

function composeRaw(method: string, url: string, headers: string, body: string): string {
  let path = '/'
  let host = ''
  try {
    const u = new URL(url)
    path = u.pathname + u.search
    host = u.host
  } catch {}
  let raw = `${method} ${path || '/'} HTTP/1.1\r\n`
  if (host) raw += `Host: ${host}\r\n`
  const headerLines = headers.split('\n').filter(l => l.trim() && !l.trim().toLowerCase().startsWith('host:'))
  for (const line of headerLines) {
    raw += `${line.trim()}\r\n`
  }
  raw += '\r\n'
  if (body) raw += body
  return raw
}

function parseRaw(raw: string, prevTarget: string): { method: string, path: string, host: string, headers: string, body: string, target: string } {
  const sep = raw.indexOf('\r\n\r\n') >= 0 ? '\r\n\r\n' : '\n\n'
  const sepIdx = raw.indexOf(sep)
  const headerBlock = sepIdx >= 0 ? raw.substring(0, sepIdx) : raw
  const body = sepIdx >= 0 ? raw.substring(sepIdx + sep.length) : ''

  const lineBreak = headerBlock.includes('\r\n') ? '\r\n' : '\n'
  const lines = headerBlock.split(lineBreak)
  const reqLine = lines[0] || ''
  const match = reqLine.match(/^(\w+)\s+(\S+)(?:\s+HTTP\/[\d.]+)?/)
  const method = match ? match[1] : 'GET'
  const path = match ? match[2] : '/'

  const headerLines = lines.slice(1)
  let host = ''
  const headers: string[] = []
  for (const line of headerLines) {
    if (line.trim().toLowerCase().startsWith('host:')) {
      host = line.substring(line.indexOf(':') + 1).trim()
    }
    headers.push(line.trim())
  }

  let target = prevTarget
  if (host) {
    try {
      const u = new URL(prevTarget)
      u.host = host
      u.pathname = path.split('?')[0] || '/'
      u.search = path.includes('?') ? '?' + path.split('?').slice(1).join('?') : ''
      target = u.toString()
    } catch {
      const scheme = prevTarget.startsWith('https') ? 'https' : 'http'
      target = `${scheme}://${host}${path}`
    }
  }

  return { method, path, host, headers: headers.join('\n'), body, target }
}

function getMethodFromRaw(raw: string): string {
  const match = raw.match(/^(\w+)\s/)
  return match ? match[1] : 'GET'
}

function statusColor(code: number): string {
  if (code < 200) return 'text-blue-400'
  if (code < 300) return 'text-green-400'
  if (code < 400) return 'text-cyan-400'
  if (code < 500) return 'text-orange-400'
  return 'text-red-400'
}

function statusBg(code: number): string {
  if (code < 200) return 'bg-blue-500/10'
  if (code < 300) return 'bg-green-500/10'
  if (code < 400) return 'bg-cyan-500/10'
  if (code < 500) return 'bg-orange-500/10'
  return 'bg-red-500/10'
}

function prettyBody(body: string, headers: string): string {
  const ct = headers.toLowerCase()
  if (ct.includes('json') || body.trimStart().startsWith('{') || body.trimStart().startsWith('[')) {
    try { return JSON.stringify(JSON.parse(body), null, 2) } catch {}
  }
  return body
}

function syntaxHighlightRequest(raw: string): React.ReactNode {
  const sep = raw.indexOf('\r\n\r\n') >= 0 ? '\r\n\r\n' : '\n\n'
  const sepIdx = raw.indexOf(sep)
  const headerBlock = sepIdx >= 0 ? raw.substring(0, sepIdx) : raw
  const body = sepIdx >= 0 ? raw.substring(sepIdx + sep.length) : ''

  const lineBreak = headerBlock.includes('\r\n') ? '\r\n' : '\n'
  const lines = headerBlock.split(lineBreak)

  const parts: React.ReactNode[] = []

  // Request line
  if (lines[0]) {
    const rlMatch = lines[0].match(/^(\w+)(\s+)(\S+)(\s+.+)?$/)
    if (rlMatch) {
      const methodColor = METHOD_COLORS[rlMatch[1]] || 'text-cyan-400'
      parts.push(
        <span key="method" className={cn('font-bold', methodColor)}>{rlMatch[1]}</span>,
        <span key="sp1">{rlMatch[2]}</span>,
        <span key="path" className="text-orange-300">{rlMatch[3]}</span>,
        rlMatch[4] && <span key="ver" className="text-text-muted">{rlMatch[4]}</span>
      )
    } else {
      parts.push(<span key="rl">{lines[0]}</span>)
    }
    parts.push(<span key="rl-br">{'\n'}</span>)
  }

  // Header lines
  for (let i = 1; i < lines.length; i++) {
    const colIdx = lines[i].indexOf(':')
    if (colIdx > 0) {
      parts.push(
        <span key={`hk-${i}`} className="text-purple-400">{lines[i].substring(0, colIdx)}</span>,
        <span key={`hc-${i}`} className="text-text-muted">:</span>,
        <span key={`hv-${i}`} className="text-text-secondary">{lines[i].substring(colIdx + 1)}</span>
      )
    } else {
      parts.push(<span key={`h-${i}`}>{lines[i]}</span>)
    }
    parts.push(<span key={`hbr-${i}`}>{'\n'}</span>)
  }

  // Blank line separator
  parts.push(<span key="sep">{'\n'}</span>)

  // Body - try JSON highlight
  if (body) {
    try {
      const parsed = JSON.parse(body)
      const formatted = JSON.stringify(parsed, null, 2)
      parts.push(<span key="body" className="text-green-300">{formatted}</span>)
    } catch {
      parts.push(<span key="body" className="text-text-primary">{body}</span>)
    }
  }

  return parts
}

function hexDump(str: string): string {
  const lines: string[] = []
  const enc = new TextEncoder()
  const bytes = enc.encode(str)
  for (let off = 0; off < bytes.length && off < 10240; off += 16) {
    const slice = bytes.slice(off, off + 16)
    const hex = Array.from(slice).map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(slice).map(b => (b >= 0x20 && b < 0x7f) ? String.fromCharCode(b) : '.').join('')
    lines.push(`${off.toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  |${ascii}|`)
  }
  if (bytes.length > 10240) lines.push(`\n... truncated (${bytes.length} bytes total)`)
  return lines.join('\n')
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function extractParams(raw: string): Array<{ key: string; value: string }> {
  const match = raw.match(/^\w+\s+(\S+)/)
  if (!match) return []
  const path = match[1]
  const qIdx = path.indexOf('?')
  if (qIdx < 0) return []
  const qs = path.substring(qIdx + 1)
  return qs.split('&').filter(Boolean).map(p => {
    const [key, ...rest] = p.split('=')
    return { key: decodeURIComponent(key || ''), value: decodeURIComponent(rest.join('=') || '') }
  })
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200) }}
      className="p-1 rounded hover:bg-surface-3 text-text-muted hover:text-text-secondary transition-colors"
      title="Copy"
    >
      {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
    </button>
  )
}

const DEFAULT_RAW = `GET / HTTP/1.1\r\nHost: \r\nUser-Agent: HexForge/0.1\r\nAccept: */*\r\nAccept-Encoding: gzip, deflate\r\n\r\n`

export function Repeater() {
  const repeaterQueue = useAppStore(s => s.repeaterQueue)
  const [tabs, setTabs] = useState<RepeaterTab[]>([
    {
      id: '1',
      name: 'Request 1',
      target: '',
      raw: DEFAULT_RAW,
      response: null,
      sending: false,
      followRedirects: false,
      history: [],
      historyIndex: -1
    }
  ])
  const [activeTab, setActiveTab] = useState('1')
  const [reqView, setReqView] = useState<RequestView>('raw')
  const [resView, setResView] = useState<ResponseView>('pretty')
  const targetRef = useRef<HTMLInputElement>(null)
  const nextTabNum = useRef(2)

  useEffect(() => {
    if (repeaterQueue.length === 0) return
    const item = useAppStore.getState().popRepeaterQueue()
    if (!item) return
    const id = String(Date.now())
    nextTabNum.current++
    const headerStr = Object.entries(item.headers || {})
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n') || 'User-Agent: HexForge/0.1\nAccept: */*'
    const raw = composeRaw(item.method, item.url, headerStr, item.body || '')
    const pathLabel = (() => { try { return new URL(item.url).pathname.slice(0, 20) } catch { return '' } })()
    setTabs(prev => [...prev, {
      id,
      name: `${item.method} ${pathLabel}`,
      target: item.url,
      raw,
      response: null,
      sending: false,
      followRedirects: false,
      history: [],
      historyIndex: -1
    }])
    setActiveTab(id)
  }, [repeaterQueue])

  const tab = tabs.find(t => t.id === activeTab)

  const updateTab = useCallback((updates: Partial<RepeaterTab>) => {
    setTabs(prev => prev.map(t => t.id === activeTab ? { ...t, ...updates } : t))
  }, [activeTab])

  const addTab = useCallback(() => {
    const id = String(Date.now())
    const num = nextTabNum.current++
    setTabs(prev => [...prev, {
      id,
      name: `Request ${num}`,
      target: '',
      raw: DEFAULT_RAW,
      response: null,
      sending: false,
      followRedirects: false,
      history: [],
      historyIndex: -1
    }])
    setActiveTab(id)
  }, [])

  const closeTab = useCallback((id: string) => {
    setTabs(prev => {
      const remaining = prev.filter(t => t.id !== id)
      if (remaining.length === 0) return prev
      if (activeTab === id) setActiveTab(remaining[0].id)
      return remaining
    })
  }, [activeTab])

  const handleTargetChange = useCallback((newTarget: string) => {
    if (!tab) return
    const parsed = parseRaw(tab.raw, tab.target)
    const newRaw = composeRaw(parsed.method, newTarget, parsed.headers, parsed.body)
    updateTab({ target: newTarget, raw: newRaw })
  }, [tab, updateTab])

  const handleRawChange = useCallback((newRaw: string) => {
    if (!tab) return
    const parsed = parseRaw(newRaw, tab.target)
    updateTab({ raw: newRaw, target: parsed.target })
  }, [tab, updateTab])

  const sendRequest = useCallback(async () => {
    if (!tab || tab.sending) return
    const parsed = parseRaw(tab.raw, tab.target)
    if (!parsed.host && !tab.target) return

    updateTab({ sending: true, error: undefined })

    const url = tab.target || parsed.target
    try {
      const result = await window.omega.repeater.send({
        method: parsed.method,
        url,
        headers: parsed.headers,
        body: parsed.body || null,
        followRedirects: tab.followRedirects
      })

      if (result.success && result.data) {
        const resp = result.data as RepeaterResponse
        const entry: HistoryEntry = {
          raw: tab.raw,
          target: tab.target,
          response: resp,
          timestamp: Date.now()
        }
        updateTab({
          sending: false,
          response: resp,
          history: [...tab.history.slice(0, tab.historyIndex + 1), entry],
          historyIndex: tab.historyIndex + 1
        })
        setResView('pretty')
      } else {
        const entry: HistoryEntry = {
          raw: tab.raw,
          target: tab.target,
          response: null,
          error: result.error || 'Request failed',
          timestamp: Date.now()
        }
        updateTab({
          sending: false,
          response: null,
          error: result.error || 'Request failed',
          history: [...tab.history.slice(0, tab.historyIndex + 1), entry],
          historyIndex: tab.historyIndex + 1
        })
      }
    } catch (err) {
      updateTab({ sending: false, error: String(err) })
    }
  }, [tab, updateTab])

  const navigateHistory = useCallback((direction: -1 | 1) => {
    if (!tab) return
    const newIdx = tab.historyIndex + direction
    if (newIdx < 0 || newIdx >= tab.history.length) return
    const entry = tab.history[newIdx]
    updateTab({
      raw: entry.raw,
      target: entry.target,
      response: entry.response,
      error: entry.error,
      historyIndex: newIdx
    })
  }, [tab, updateTab])

  const curMethod = tab ? getMethodFromRaw(tab.raw) : 'GET'
  const reqParams = useMemo(() => tab ? extractParams(tab.raw) : [], [tab?.raw])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        sendRequest()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [sendRequest])

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-surface-0">
      {/* Tab Bar */}
      <div className="flex items-center bg-surface-1 border-b border-border flex-shrink-0">
        <div className="flex items-center overflow-x-auto flex-1">
          {tabs.map(t => {
            const m = getMethodFromRaw(t.raw)
            return (
              <div
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 cursor-pointer text-xs border-r border-border min-w-0 group',
                  t.id === activeTab
                    ? 'bg-surface-0 text-text-primary'
                    : 'bg-surface-1 text-text-muted hover:text-text-secondary hover:bg-surface-2'
                )}
              >
                <span className={cn('font-bold text-2xs', METHOD_COLORS[m] || 'text-text-secondary')}>
                  {m}
                </span>
                <span className="truncate max-w-[120px]">
                  {t.target ? (() => { try { return new URL(t.target).pathname } catch { return t.name } })() : t.name}
                </span>
                {t.sending && <Loader2 size={10} className="animate-spin text-accent" />}
                {tabs.length > 1 && (
                  <button
                    onClick={e => { e.stopPropagation(); closeTab(t.id) }}
                    className="ml-auto p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-surface-3 text-text-muted transition-opacity"
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <button onClick={addTab} className="p-1.5 text-text-muted hover:text-text-secondary hover:bg-surface-2 flex-shrink-0">
          <Plus size={14} />
        </button>
      </div>

      {tab && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Target Bar */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-surface-1 flex-shrink-0">
            <span className={cn('px-2 py-1 rounded text-xs font-mono font-bold bg-surface-2 border border-border', METHOD_COLORS[curMethod] || 'text-text-primary')}>
              {curMethod}
            </span>

            <div className="flex-1 relative">
              <input
                ref={targetRef}
                type="text"
                value={tab.target}
                onChange={e => handleTargetChange(e.target.value)}
                placeholder="https://example.com/api/endpoint"
                className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendRequest() } }}
              />
            </div>

            <button
              onClick={sendRequest}
              disabled={!tab.target || tab.sending}
              className={cn(
                'flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-medium transition-all',
                tab.sending
                  ? 'bg-surface-3 text-text-muted cursor-wait'
                  : 'bg-accent hover:bg-accent-hover text-white disabled:opacity-40 disabled:cursor-not-allowed'
              )}
            >
              {tab.sending ? (
                <><Loader2 size={12} className="animate-spin" /> Sending...</>
              ) : (
                <><Send size={12} /> Send</>
              )}
            </button>

            <div className="flex items-center gap-2 border-l border-border pl-2">
              <button
                onClick={() => updateTab({ followRedirects: !tab.followRedirects })}
                className={cn(
                  'flex items-center gap-1 px-2 py-1 rounded text-2xs transition-colors',
                  tab.followRedirects
                    ? 'bg-accent-muted text-accent'
                    : 'text-text-muted hover:text-text-secondary'
                )}
                title="Follow redirects"
              >
                {tab.followRedirects ? <ToggleRight size={12} /> : <ToggleLeft size={12} />}
                Redirects
              </button>

              {tab.history.length > 0 && (
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => navigateHistory(-1)}
                    disabled={tab.historyIndex <= 0}
                    className="p-1 rounded text-text-muted hover:text-text-secondary disabled:opacity-30 transition-colors"
                    title="Previous request"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <span className="text-2xs text-text-muted tabular-nums">
                    {tab.historyIndex + 1}/{tab.history.length}
                  </span>
                  <button
                    onClick={() => navigateHistory(1)}
                    disabled={tab.historyIndex >= tab.history.length - 1}
                    className="p-1 rounded text-text-muted hover:text-text-secondary disabled:opacity-30 transition-colors"
                    title="Next request"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Main Content: Request / Response split */}
          <ResizablePanel direction="horizontal" defaultSplit={45} minSize={250}>
            {/* Request Panel — Burp-style raw editor */}
            <div className="flex flex-col h-full overflow-hidden">
              <div className="flex items-center border-b border-border bg-surface-1 flex-shrink-0">
                {(['raw', 'pretty', 'hex', 'params'] as RequestView[]).map(v => (
                  <button
                    key={v}
                    onClick={() => setReqView(v)}
                    className={cn(
                      'px-3 py-1.5 text-2xs font-medium border-b-2 transition-colors capitalize',
                      reqView === v
                        ? 'border-accent text-accent'
                        : 'border-transparent text-text-muted hover:text-text-secondary'
                    )}
                  >
                    {v === 'params' ? `Params${reqParams.length ? ` (${reqParams.length})` : ''}` : v}
                  </button>
                ))}
                <div className="ml-auto pr-2">
                  <CopyBtn text={tab.raw} />
                </div>
              </div>

              <div className="flex-1 flex flex-col" style={{ minHeight: 0 }}>
                {reqView === 'raw' && (
                  <textarea
                    value={tab.raw}
                    onChange={e => handleRawChange(e.target.value)}
                    className="flex-1 p-3 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none leading-5"
                    style={{ minHeight: 0, tabSize: 4 }}
                    spellCheck={false}
                    placeholder={`GET / HTTP/1.1\r\nHost: example.com\r\nUser-Agent: HexForge/0.1\r\n\r\n`}
                  />
                )}
                {reqView === 'pretty' && (
                  <div className="flex-1 overflow-auto p-3">
                    <pre className="text-xs font-mono whitespace-pre-wrap leading-5">
                      {syntaxHighlightRequest(tab.raw)}
                    </pre>
                  </div>
                )}
                {reqView === 'hex' && (
                  <div className="flex-1 overflow-auto p-3">
                    <pre className="text-2xs font-mono text-text-muted whitespace-pre leading-5">
                      {hexDump(tab.raw)}
                    </pre>
                  </div>
                )}
                {reqView === 'params' && (
                  <div className="flex-1 overflow-auto">
                    {reqParams.length === 0 ? (
                      <div className="p-4 text-xs text-text-muted">
                        No query parameters. Add them to the request path:<br/>
                        <code className="text-2xs text-accent bg-surface-2 px-1 rounded">GET /path?key=value&amp;foo=bar HTTP/1.1</code>
                      </div>
                    ) : (
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b border-border-muted">
                            <th className="text-left py-1.5 px-3 text-text-muted font-medium text-2xs">Parameter</th>
                            <th className="text-left py-1.5 px-3 text-text-muted font-medium text-2xs">Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reqParams.map((p, i) => (
                            <tr key={i} className="border-b border-border-muted hover:bg-surface-2 transition-colors">
                              <td className="py-1.5 px-3 text-accent">{p.key}</td>
                              <td className="py-1.5 px-3 text-text-secondary break-all">{p.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Response Panel */}
            <div className="flex flex-col h-full overflow-hidden">
              {tab.sending ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={24} className="animate-spin text-accent" />
                  <span className="text-xs text-text-muted">Sending request...</span>
                </div>
              ) : tab.error && !tab.response ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4">
                  <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                    <X size={20} className="text-red-400" />
                  </div>
                  <span className="text-xs text-red-400 font-medium">Request Failed</span>
                  <span className="text-2xs text-text-muted text-center max-w-sm">{tab.error}</span>
                </div>
              ) : tab.response ? (
                <div className="flex flex-col h-full">
                  {/* Response Status Bar */}
                  <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-surface-1 flex-shrink-0">
                    <span className={cn(
                      'px-2 py-0.5 rounded text-xs font-bold font-mono',
                      statusColor(tab.response.statusCode),
                      statusBg(tab.response.statusCode)
                    )}>
                      {tab.response.statusCode} {tab.response.statusText}
                    </span>
                    <div className="flex items-center gap-3 text-2xs text-text-muted ml-auto">
                      <span className="flex items-center gap-1">
                        <Clock size={10} />
                        {tab.response.duration}ms
                      </span>
                      <span>{formatSize(tab.response.size)}</span>
                    </div>
                    <CopyBtn text={tab.response.body} />
                  </div>

                  {/* Response View Tabs */}
                  <div className="flex items-center border-b border-border bg-surface-1 flex-shrink-0">
                    {(['pretty', 'headers', 'raw', 'hex'] as ResponseView[]).map(v => (
                      <button
                        key={v}
                        onClick={() => setResView(v)}
                        className={cn(
                          'px-3 py-1.5 text-2xs font-medium border-b-2 transition-colors capitalize',
                          resView === v
                            ? 'border-accent text-accent'
                            : 'border-transparent text-text-muted hover:text-text-secondary'
                        )}
                      >
                        {v}
                      </button>
                    ))}
                  </div>

                  {/* Response Content */}
                  <div className="flex-1 overflow-auto p-3">
                    {resView === 'pretty' && (
                      <pre className="text-xs font-mono text-text-primary whitespace-pre-wrap leading-5">
                        {prettyBody(tab.response.body, tab.response.headers) || (
                          <span className="text-text-muted italic">Empty response body</span>
                        )}
                      </pre>
                    )}
                    {resView === 'headers' && (
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b border-border-muted">
                            <th className="text-left py-1.5 pr-4 text-text-muted font-medium text-2xs w-52">Header</th>
                            <th className="text-left py-1.5 text-text-muted font-medium text-2xs">Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tab.response.headers.split(/\r?\n/).filter(Boolean).map((line, i) => {
                            const idx = line.indexOf(':')
                            const key = idx > 0 ? line.substring(0, idx).trim() : line
                            const val = idx > 0 ? line.substring(idx + 1).trim() : ''
                            return (
                              <tr key={i} className="border-b border-border-muted hover:bg-surface-2 transition-colors">
                                <td className="py-1 pr-4 text-accent whitespace-nowrap">{key}</td>
                                <td className="py-1 text-text-secondary break-all">{val}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                    {resView === 'raw' && (
                      <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap leading-5">
                        {`HTTP/1.1 ${tab.response.statusCode} ${tab.response.statusText}\r\n${tab.response.headers}\r\n\r\n${tab.response.body}`}
                      </pre>
                    )}
                    {resView === 'hex' && (
                      <pre className="text-2xs font-mono text-text-muted whitespace-pre leading-5">
                        {hexDump(tab.response.body)}
                      </pre>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted">
                  <Send size={28} className="opacity-20" />
                  <span className="text-xs">Send a request to see the response</span>
                  <span className="text-2xs opacity-60">Ctrl+Enter to send</span>
                </div>
              )}
            </div>
          </ResizablePanel>
        </div>
      )}
    </div>
  )
}
