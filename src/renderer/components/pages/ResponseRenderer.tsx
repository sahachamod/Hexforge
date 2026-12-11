import React, { useState, useCallback, useRef } from 'react'
import {
  Send, Globe, Code2, FileText, Eye, Braces, Copy, Check, Trash2,
  ChevronDown, ChevronRight, Plus, X, Clock, ArrowLeftRight,
  ToggleLeft, ToggleRight, Loader2, History, AlertTriangle
} from 'lucide-react'
import { cn } from '../../lib/utils'

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS' | 'HEAD'
type ViewTab = 'rendered' | 'source' | 'headers' | 'json'

interface HeaderEntry { key: string; value: string; enabled: boolean }

interface ResponseData {
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
  contentType: string
  contentLength: number
  time: number
  url: string
  method: HttpMethod
}

interface HistoryEntry {
  id: number
  url: string
  method: HttpMethod
  status: number
  time: number
  timestamp: number
  response: ResponseData
}

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: 'text-green-400 bg-green-500/10',
  POST: 'text-blue-400 bg-blue-500/10',
  PUT: 'text-yellow-400 bg-yellow-500/10',
  DELETE: 'text-red-400 bg-red-500/10',
  PATCH: 'text-purple-400 bg-purple-500/10',
  OPTIONS: 'text-cyan-400 bg-cyan-500/10',
  HEAD: 'text-gray-400 bg-gray-500/10',
}

function statusColor(code: number) {
  if (code >= 200 && code < 300) return 'text-green-400 bg-green-500/10 border-green-500/20'
  if (code >= 300 && code < 400) return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
  if (code >= 400 && code < 500) return 'text-orange-400 bg-orange-500/10 border-orange-500/20'
  return 'text-red-400 bg-red-500/10 border-red-500/20'
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200) }}
      className="flex items-center gap-1 px-2 py-1 text-2xs text-text-muted hover:text-text-secondary bg-surface-2 rounded transition-colors"
    >
      {copied ? <><Check size={10} /> Copied</> : <><Copy size={10} /> Copy</>}
    </button>
  )
}

function JsonNode({ data, name, depth = 0, defaultOpen = true }: { data: any; name?: string; depth?: number; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen && depth < 3)

  if (data === null) return <span className="text-orange-400">null</span>
  if (typeof data === 'boolean') return <span className="text-purple-400">{String(data)}</span>
  if (typeof data === 'number') return <span className="text-blue-400">{data}</span>
  if (typeof data === 'string') return <span className="text-green-400">"{data.length > 200 ? data.slice(0, 200) + '…' : data}"</span>

  const isArray = Array.isArray(data)
  const entries = isArray ? data.map((v: any, i: number) => [String(i), v]) : Object.entries(data)
  const bracket = isArray ? ['[', ']'] : ['{', '}']

  return (
    <span>
      <button onClick={() => setOpen(!open)} className="inline-flex items-center text-text-muted hover:text-text-secondary">
        {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        {name && <span className="text-accent mr-1">"{name}"</span>}
        {name && <span className="text-text-muted mr-1">:</span>}
        <span className="text-text-muted">{bracket[0]}</span>
        {!open && <span className="text-text-muted mx-1">…{entries.length} items…</span>}
        {!open && <span className="text-text-muted">{bracket[1]}</span>}
      </button>
      {open && (
        <div className="ml-4 border-l border-border/30 pl-2">
          {entries.map(([k, v]: [string, any], i: number) => (
            <div key={k + '-' + i} className="leading-6">
              {typeof v === 'object' && v !== null ? (
                <JsonNode data={v} name={isArray ? undefined : k} depth={depth + 1} />
              ) : (
                <>
                  {!isArray && <><span className="text-accent">"{k}"</span><span className="text-text-muted">: </span></>}
                  <JsonNode data={v} depth={depth + 1} />
                  {i < entries.length - 1 && <span className="text-text-muted">,</span>}
                </>
              )}
            </div>
          ))}
          <span className="text-text-muted">{bracket[1]}</span>
        </div>
      )}
    </span>
  )
}

function SourceView({ body, contentType }: { body: string; contentType: string }) {
  const lines = body.split('\n')
  const gutterWidth = String(lines.length).length

  return (
    <div className="flex font-mono text-xs overflow-auto h-full">
      <div className="flex-shrink-0 select-none text-right pr-3 pl-2 py-2 text-text-muted bg-surface-1 border-r border-border sticky left-0">
        {lines.map((_, i) => (
          <div key={i} className="leading-5" style={{ minWidth: `${gutterWidth}ch` }}>{i + 1}</div>
        ))}
      </div>
      <pre className="flex-1 p-2 leading-5 text-text-secondary overflow-x-auto whitespace-pre">
        {lines.map((line, i) => {
          if (contentType.includes('html') || contentType.includes('xml')) {
            const colored = line
              .replace(/(&lt;\/?\w+)/g, '<span class="text-blue-400">$1</span>')
              .replace(/([\w-]+)=/g, '<span class="text-yellow-400">$1</span>=')
              .replace(/"([^"]*)"/g, '"<span class="text-green-400">$1</span>"')
            return <div key={i} dangerouslySetInnerHTML={{ __html: colored }} />
          }
          return <div key={i}>{line}</div>
        })}
      </pre>
    </div>
  )
}

export function ResponseRenderer() {
  const [url, setUrl] = useState('')
  const [method, setMethod] = useState<HttpMethod>('GET')
  const [activeTab, setActiveTab] = useState<ViewTab>('rendered')
  const [loading, setLoading] = useState(false)
  const [response, setResponse] = useState<ResponseData | null>(null)
  const [error, setError] = useState('')
  const [headers, setHeaders] = useState<HeaderEntry[]>([
    { key: 'User-Agent', value: 'HexForge/1.0', enabled: true },
    { key: 'Accept', value: '*/*', enabled: true },
  ])
  const [requestBody, setRequestBody] = useState('')
  const [followRedirects, setFollowRedirects] = useState(true)
  const [showConfig, setShowConfig] = useState(false)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [showHistory, setShowHistory] = useState(true)
  const [compareMode, setCompareMode] = useState(false)
  const [compareResponse, setCompareResponse] = useState<ResponseData | null>(null)
  const [showMethodDrop, setShowMethodDrop] = useState(false)
  const nextId = useRef(1)

  const sendRequest = useCallback(async () => {
    if (!url.trim() || loading) return
    let targetUrl = url.trim()
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) targetUrl = 'https://' + targetUrl

    setLoading(true)
    setError('')
    const start = Date.now()

    try {
      const reqHeaders: Record<string, string> = {}
      headers.filter(h => h.enabled && h.key.trim()).forEach(h => { reqHeaders[h.key.trim()] = h.value })

      const opts: RequestInit = {
        method,
        headers: reqHeaders,
        redirect: followRedirects ? 'follow' : 'manual',
      }
      if (['POST', 'PUT', 'PATCH'].includes(method) && requestBody) {
        opts.body = requestBody
      }

      const res = await fetch(targetUrl, opts)
      const body = await res.text()
      const elapsed = Date.now() - start

      const respHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => { respHeaders[k] = v })

      const respData: ResponseData = {
        status: res.status,
        statusText: res.statusText,
        headers: respHeaders,
        body,
        contentType: respHeaders['content-type'] || '',
        contentLength: body.length,
        time: elapsed,
        url: targetUrl,
        method,
      }

      if (compareMode && response) {
        setCompareResponse(respData)
      } else {
        setResponse(respData)
      }

      setHistory(prev => [{
        id: nextId.current++,
        url: targetUrl,
        method,
        status: res.status,
        time: elapsed,
        timestamp: Date.now(),
        response: respData,
      }, ...prev].slice(0, 50))

      if (respHeaders['content-type']?.includes('json')) {
        setActiveTab('json')
      } else if (respHeaders['content-type']?.includes('html')) {
        setActiveTab('rendered')
      }
    } catch (e) {
      setError(String((e as Error).message))
    }
    setLoading(false)
  }, [url, method, headers, requestBody, followRedirects, loading, compareMode, response])

  const addHeader = () => setHeaders([...headers, { key: '', value: '', enabled: true }])
  const removeHeader = (i: number) => setHeaders(headers.filter((_, idx) => idx !== i))
  const updateHeader = (i: number, field: keyof HeaderEntry, val: any) => {
    const h = [...headers]; (h[i] as any)[field] = val; setHeaders(h)
  }

  const loadHistory = (entry: HistoryEntry) => {
    setUrl(entry.url)
    setMethod(entry.method)
    setResponse(entry.response)
    setError('')
  }

  const isJson = response?.contentType?.includes('json')
  let parsedJson: any = null
  if (isJson && response) {
    try { parsedJson = JSON.parse(response.body) } catch {}
  }

  const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD']
  const TABS: { key: ViewTab; label: string; icon: React.ElementType }[] = [
    { key: 'rendered', label: 'Rendered', icon: Eye },
    { key: 'source', label: 'Source', icon: Code2 },
    { key: 'headers', label: 'Headers', icon: FileText },
    { key: 'json', label: 'JSON', icon: Braces },
  ]

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* History Sidebar */}
      {showHistory && (
        <div className="w-56 flex-shrink-0 border-r border-border bg-surface-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
              <History size={12} /> History
            </div>
            <button onClick={() => setHistory([])} className="text-text-muted hover:text-red-400 transition-colors">
              <Trash2 size={11} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {history.length === 0 && (
              <p className="text-2xs text-text-muted p-3 text-center">No requests yet</p>
            )}
            {history.map(h => (
              <button
                key={h.id}
                onClick={() => loadHistory(h)}
                className={cn(
                  'w-full text-left px-3 py-2 border-b border-border/50 hover:bg-surface-2 transition-colors',
                  response?.url === h.url && response?.status === h.status && 'bg-accent/5'
                )}
              >
                <div className="flex items-center gap-2">
                  <span className={cn('text-2xs font-bold px-1.5 py-0.5 rounded', METHOD_COLORS[h.method])}>{h.method}</span>
                  <span className={cn('text-2xs font-mono px-1.5 py-0.5 rounded border', statusColor(h.status))}>{h.status}</span>
                </div>
                <div className="text-2xs text-text-secondary font-mono truncate mt-1">{h.url.replace(/^https?:\/\//, '')}</div>
                <div className="text-[9px] text-text-muted mt-0.5">{h.time}ms · {new Date(h.timestamp).toLocaleTimeString()}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* URL Bar */}
        <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="p-2 text-text-muted hover:text-text-secondary bg-surface-0 border border-border rounded-lg transition-colors"
              title="Toggle history"
            >
              <History size={14} />
            </button>

            {/* Method Selector */}
            <div className="relative">
              <button
                onClick={() => setShowMethodDrop(!showMethodDrop)}
                className={cn('flex items-center gap-1 px-3 py-2 rounded-lg border border-border text-xs font-bold min-w-[85px] justify-center', METHOD_COLORS[method])}
              >
                {method} <ChevronDown size={10} />
              </button>
              {showMethodDrop && (
                <div className="absolute top-full mt-1 left-0 bg-surface-1 border border-border rounded-lg shadow-xl z-50 overflow-hidden">
                  {METHODS.map(m => (
                    <button
                      key={m}
                      onClick={() => { setMethod(m); setShowMethodDrop(false) }}
                      className={cn('block w-full text-left px-4 py-2 text-xs font-bold hover:bg-surface-2 transition-colors', METHOD_COLORS[m])}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* URL Input */}
            <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg overflow-hidden focus-within:border-accent transition-colors">
              <span className="pl-3 text-text-muted"><Globe size={14} /></span>
              <input
                type="text"
                value={url}
                onChange={e => setUrl(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') sendRequest() }}
                placeholder="Enter URL (e.g. https://api.example.com/users)"
                className="flex-1 px-3 py-2.5 bg-transparent text-sm text-text-primary placeholder-text-muted focus:outline-none font-mono"
              />
            </div>

            <button
              onClick={sendRequest}
              disabled={!url.trim() || loading}
              className={cn(
                'flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors',
                url.trim() && !loading ? 'bg-accent hover:bg-accent-hover text-white' : 'bg-surface-2 text-text-muted cursor-not-allowed'
              )}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Send
            </button>

            <button
              onClick={() => setShowConfig(!showConfig)}
              className={cn('p-2 rounded-lg border transition-colors', showConfig ? 'bg-accent/10 text-accent border-accent/30' : 'bg-surface-0 text-text-muted border-border hover:border-accent/30')}
              title="Request config"
            >
              <Code2 size={14} />
            </button>

            <button
              onClick={() => { setCompareMode(!compareMode); setCompareResponse(null) }}
              className={cn('p-2 rounded-lg border transition-colors', compareMode ? 'bg-purple-500/10 text-purple-400 border-purple-500/30' : 'bg-surface-0 text-text-muted border-border hover:border-purple-500/30')}
              title="Compare mode"
            >
              <ArrowLeftRight size={14} />
            </button>
          </div>

          {/* Request Config Panel */}
          {showConfig && (
            <div className="mt-3 bg-surface-0 border border-border rounded-lg p-3 space-y-3">
              {/* Headers Editor */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-text-primary">Headers</span>
                  <button onClick={addHeader} className="text-2xs text-accent hover:text-accent-hover flex items-center gap-1"><Plus size={10} /> Add</button>
                </div>
                <div className="space-y-1.5">
                  {headers.map((h, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <button onClick={() => updateHeader(i, 'enabled', !h.enabled)} className={cn('text-text-muted', h.enabled && 'text-green-400')}>
                        {h.enabled ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                      </button>
                      <input
                        value={h.key}
                        onChange={e => updateHeader(i, 'key', e.target.value)}
                        placeholder="Header name"
                        className="flex-1 px-2 py-1.5 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      <input
                        value={h.value}
                        onChange={e => updateHeader(i, 'value', e.target.value)}
                        placeholder="Value"
                        className="flex-[2] px-2 py-1.5 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      <button onClick={() => removeHeader(i)} className="text-text-muted hover:text-red-400"><X size={12} /></button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Body (for POST/PUT/PATCH) */}
              {['POST', 'PUT', 'PATCH'].includes(method) && (
                <div>
                  <span className="text-xs font-semibold text-text-primary block mb-2">Request Body</span>
                  <textarea
                    value={requestBody}
                    onChange={e => setRequestBody(e.target.value)}
                    placeholder='{"key": "value"}'
                    rows={4}
                    className="w-full px-3 py-2 bg-surface-1 border border-border rounded-lg text-xs font-mono text-text-primary focus:outline-none focus:border-accent resize-y"
                  />
                </div>
              )}

              {/* Options */}
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                  <button onClick={() => setFollowRedirects(!followRedirects)} className={cn(followRedirects ? 'text-green-400' : 'text-text-muted')}>
                    {followRedirects ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                  </button>
                  Follow Redirects
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Response Info Bar */}
        {response && (
          <div className="flex-shrink-0 flex items-center gap-3 px-4 py-2 border-b border-border bg-surface-1">
            <span className={cn('text-xs font-bold px-2.5 py-1 rounded border', statusColor(response.status))}>
              {response.status} {response.statusText}
            </span>
            <span className="text-2xs text-text-muted flex items-center gap-1"><Clock size={9} /> {response.time}ms</span>
            <span className="text-2xs text-text-muted">Type: <span className="text-text-secondary font-mono">{response.contentType.split(';')[0] || 'unknown'}</span></span>
            <span className="text-2xs text-text-muted">Size: <span className="text-text-secondary">{response.contentLength > 1024 ? `${(response.contentLength / 1024).toFixed(1)} KB` : `${response.contentLength} B`}</span></span>
            {compareMode && <span className="text-2xs text-purple-400 ml-auto">Compare Mode — send another request to compare</span>}
          </div>
        )}

        {/* View Tabs */}
        {response && (
          <div className="flex-shrink-0 flex items-center gap-1 px-4 py-1.5 border-b border-border bg-surface-1">
            {TABS.map(t => (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                  activeTab === t.key ? 'bg-accent/10 text-accent' : 'text-text-muted hover:text-text-secondary hover:bg-surface-2'
                )}
              >
                <t.icon size={12} /> {t.label}
              </button>
            ))}
            <div className="ml-auto">
              <CopyBtn text={response.body} />
            </div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-hidden flex">
          {/* Primary Response */}
          <div className={cn('flex-1 overflow-auto', compareMode && compareResponse && 'border-r border-border')}>
            {!response && !error && (
              <div className="flex flex-col items-center justify-center h-full gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent/10 to-blue-500/10 flex items-center justify-center">
                  <Globe size={28} className="text-accent/50" />
                </div>
                <h2 className="text-base font-bold text-text-primary">Response Renderer</h2>
                <p className="text-xs text-text-secondary text-center max-w-md">
                  Send an HTTP request to view and render the response. Supports HTML rendering, JSON formatting, source view, and header inspection.
                </p>
              </div>
            )}

            {error && (
              <div className="p-6">
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                  <AlertTriangle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-red-400">Request Failed</div>
                    <div className="text-xs text-text-secondary mt-1">{error}</div>
                  </div>
                </div>
              </div>
            )}

            {response && activeTab === 'rendered' && (
              <iframe
                srcDoc={response.body}
                sandbox="allow-same-origin"
                className="w-full h-full bg-white border-0"
                title="Rendered Response"
              />
            )}

            {response && activeTab === 'source' && (
              <SourceView body={response.body} contentType={response.contentType} />
            )}

            {response && activeTab === 'headers' && (
              <div className="p-4 space-y-4 overflow-auto">
                <div>
                  <h3 className="text-xs font-semibold text-text-primary mb-2 flex items-center gap-1.5">
                    <Send size={11} /> Request Headers
                  </h3>
                  <div className="bg-surface-1 border border-border rounded-lg overflow-hidden">
                    {headers.filter(h => h.enabled && h.key).map((h, i) => (
                      <div key={i} className="flex border-b border-border/50 last:border-0">
                        <div className="w-48 flex-shrink-0 px-3 py-2 text-xs font-semibold text-accent font-mono bg-surface-2/30">{h.key}</div>
                        <div className="flex-1 px-3 py-2 text-xs text-text-secondary font-mono break-all">{h.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-text-primary mb-2 flex items-center gap-1.5">
                    <FileText size={11} /> Response Headers
                  </h3>
                  <div className="bg-surface-1 border border-border rounded-lg overflow-hidden">
                    {Object.entries(response.headers).map(([k, v]) => (
                      <div key={k} className="flex border-b border-border/50 last:border-0">
                        <div className="w-48 flex-shrink-0 px-3 py-2 text-xs font-semibold text-accent font-mono bg-surface-2/30">{k}</div>
                        <div className="flex-1 px-3 py-2 text-xs text-text-secondary font-mono break-all">{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {response && activeTab === 'json' && (
              <div className="p-4 overflow-auto">
                {parsedJson ? (
                  <div className="bg-surface-1 border border-border rounded-lg p-4 font-mono text-xs leading-6">
                    <JsonNode data={parsedJson} defaultOpen={true} />
                  </div>
                ) : (
                  <div className="text-center text-text-muted text-sm py-8">
                    Response is not valid JSON
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Compare Response (side-by-side) */}
          {compareMode && compareResponse && (
            <div className="flex-1 overflow-auto">
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-surface-1 flex-shrink-0">
                <span className={cn('text-xs font-bold px-2.5 py-1 rounded border', statusColor(compareResponse.status))}>
                  {compareResponse.status} {compareResponse.statusText}
                </span>
                <span className="text-2xs text-text-muted">{compareResponse.time}ms</span>
                <span className="text-2xs text-purple-400 ml-auto">Compare</span>
              </div>
              {activeTab === 'rendered' && (
                <iframe srcDoc={compareResponse.body} sandbox="allow-same-origin" className="w-full h-full bg-white border-0" title="Compare Rendered" />
              )}
              {activeTab === 'source' && (
                <SourceView body={compareResponse.body} contentType={compareResponse.contentType} />
              )}
              {activeTab === 'headers' && (
                <div className="p-4 space-y-4 overflow-auto">
                  <div>
                    <h3 className="text-xs font-semibold text-text-primary mb-2">Response Headers (Compare)</h3>
                    <div className="bg-surface-1 border border-border rounded-lg overflow-hidden">
                      {Object.entries(compareResponse.headers).map(([k, v]) => (
                        <div key={k} className="flex border-b border-border/50 last:border-0">
                          <div className="w-48 flex-shrink-0 px-3 py-2 text-xs font-semibold text-accent font-mono bg-surface-2/30">{k}</div>
                          <div className="flex-1 px-3 py-2 text-xs text-text-secondary font-mono break-all">{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {activeTab === 'json' && (() => {
                let parsed: any = null
                try { parsed = JSON.parse(compareResponse.body) } catch {}
                return parsed ? (
                  <div className="p-4 font-mono text-xs leading-6 bg-surface-1 border border-border rounded-lg m-4">
                    <JsonNode data={parsed} defaultOpen={true} />
                  </div>
                ) : (
                  <div className="text-center text-text-muted text-sm py-8">Not valid JSON</div>
                )
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
