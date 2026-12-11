import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Search, Filter, Download, Trash2, Repeat2, Zap, ArrowUpDown, ArrowUp, ArrowDown, X, MessageSquare, Circle } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'
import { IpcChannels } from '../../../shared/types/ipc'
import type { HttpTransaction } from '../../../shared/types/models'

type SortKey = 'id' | 'host' | 'method' | 'path' | 'responseStatusCode' | 'responseContentType' | 'responseLength' | 'duration' | 'timestamp'
type DetailTab = 'request-raw' | 'request-headers' | 'request-params' | 'response-raw' | 'response-headers' | 'response-body'

const COLUMNS: { key: SortKey; label: string; width: string }[] = [
  { key: 'id', label: '#', width: 'w-12' },
  { key: 'host', label: 'Host', width: 'w-44' },
  { key: 'method', label: 'Method', width: 'w-16' },
  { key: 'path', label: 'Path', width: 'flex-1' },
  { key: 'responseStatusCode', label: 'Status', width: 'w-16' },
  { key: 'responseContentType', label: 'MIME', width: 'w-28' },
  { key: 'responseLength', label: 'Length', width: 'w-20' },
  { key: 'duration', label: 'Time', width: 'w-16' },
  { key: 'timestamp', label: 'Time', width: 'w-20' }
]

function statusColor(code: number | null): string {
  if (!code) return 'text-text-muted'
  if (code < 300) return 'text-emerald-400'
  if (code < 400) return 'text-blue-400'
  if (code < 500) return 'text-orange-400'
  return 'text-red-400'
}

function methodColor(method: string): string {
  switch (method) {
    case 'GET': return 'text-emerald-400'
    case 'POST': return 'text-blue-400'
    case 'PUT': return 'text-orange-400'
    case 'DELETE': return 'text-red-400'
    case 'PATCH': return 'text-purple-400'
    case 'HEAD': return 'text-cyan-400'
    case 'OPTIONS': return 'text-yellow-400'
    default: return 'text-text-secondary'
  }
}

function buildRawRequest(tx: HttpTransaction): string {
  try {
    const url = new URL(tx.url)
    let raw = `${tx.method} ${url.pathname}${url.search} HTTP/1.1\r\n`
    if (tx.requestHeaders) {
      for (const [k, v] of Object.entries(tx.requestHeaders)) {
        raw += `${k}: ${v}\r\n`
      }
    }
    raw += '\r\n'
    if (tx.requestBody) raw += tx.requestBody
    return raw
  } catch {
    return `${tx.method} ${tx.path} HTTP/1.1\r\n\r\n`
  }
}

function buildRawResponse(tx: HttpTransaction): string {
  if (!tx.responseStatusCode) return '(No response received)'
  let raw = `HTTP/1.1 ${tx.responseStatusCode} ${tx.responseStatusText || ''}\r\n`
  if (tx.responseHeaders) {
    for (const [k, v] of Object.entries(tx.responseHeaders)) {
      raw += `${k}: ${v}\r\n`
    }
  }
  raw += '\r\n'
  if (tx.responseBody) raw += tx.responseBody
  return raw
}

function extractParams(url: string): [string, string][] {
  try {
    const u = new URL(url)
    return Array.from(u.searchParams.entries())
  } catch {
    return []
  }
}

export function HttpHistory() {
  const { setCurrentView } = useAppStore()
  const [transactions, setTransactions] = useState<HttpTransaction[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('timestamp')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [detailTab, setDetailTab] = useState<DetailTab>('request-raw')
  const [showDetail, setShowDetail] = useState(false)
  const [filterMethod, setFilterMethod] = useState<string>('')
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [filterMime, setFilterMime] = useState<string>('')
  const [filterHost, setFilterHost] = useState('')
  const [highlights, setHighlights] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [loading, setLoading] = useState(true)
  const tableRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  const selected = transactions.find((t) => t.id === selectedId) || null

  // Load history on mount
  useEffect(() => {
    async function loadHistory() {
      setLoading(true)
      const result = await window.omega.history.list({ limit: 1000, sortBy: 'timestamp', sortDir: 'desc' })
      if (result.success && result.data) {
        const items = (Array.isArray(result.data) ? result.data : (result.data as any).items || []) as HttpTransaction[]
        setTransactions(items.reverse())
      }
      setLoading(false)
    }
    loadHistory()
  }, [])

  // Poll for new history every 3s (catches proxy traffic events may miss)
  useEffect(() => {
    const interval = setInterval(async () => {
      const result = await window.omega.history.list({ limit: 1000 })
      if (result.success && result.data) {
        const items = (Array.isArray(result.data) ? result.data : (result.data as any).items || (result.data as any).transactions || []) as HttpTransaction[]
        setTransactions(prev => {
          if (items.length !== prev.length) return items.reverse()
          return prev
        })
      }
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  // Real-time traffic subscription
  useEffect(() => {
    const unsubReq = window.omega.on(IpcChannels.EVENT_PROXY_REQUEST, (data: unknown) => {
      const tx = data as HttpTransaction
      if (tx && tx.id) {
        setTransactions(prev => {
          const exists = prev.some(t => t.id === tx.id)
          if (exists) return prev.map(t => t.id === tx.id ? { ...t, ...tx } : t)
          return [...prev, tx]
        })
        if (autoScrollRef.current && tableRef.current) {
          setTimeout(() => {
            tableRef.current?.scrollTo({ top: tableRef.current.scrollHeight, behavior: 'smooth' })
          }, 50)
        }
      }
    })

    const unsubResp = window.omega.on(IpcChannels.EVENT_PROXY_RESPONSE, (data: unknown) => {
      const tx = data as Partial<HttpTransaction> & { id: string }
      if (tx && tx.id) {
        setTransactions(prev => prev.map(t => t.id === tx.id ? { ...t, ...tx } : t))
      }
    })

    return () => { unsubReq(); unsubResp() }
  }, [])

  const HIGHLIGHT_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7']

  const activeFilterCount = [filterMethod, filterStatus, filterMime, filterHost].filter(Boolean).length

  const clearFilters = () => {
    setFilterMethod('')
    setFilterStatus('')
    setFilterMime('')
    setFilterHost('')
    setSearchQuery('')
  }

  const toggleHighlight = (txId: string, color: string) => {
    setHighlights(prev => prev[txId] === color ? { ...prev, [txId]: '' } : { ...prev, [txId]: color })
  }

  const saveNote = (txId: string) => {
    setNotes(prev => ({ ...prev, [txId]: noteText }))
    setEditingNote(null)
    setNoteText('')
  }

  // Sort and filter
  const filtered = transactions.filter(tx => {
    if (filterMethod && tx.method !== filterMethod) return false
    if (filterStatus) {
      const code = tx.responseStatusCode
      if (filterStatus === '1xx' && (!code || code < 100 || code >= 200)) return false
      if (filterStatus === '2xx' && (!code || code < 200 || code >= 300)) return false
      if (filterStatus === '3xx' && (!code || code < 300 || code >= 400)) return false
      if (filterStatus === '4xx' && (!code || code < 400 || code >= 500)) return false
      if (filterStatus === '5xx' && (!code || code < 500 || code >= 600)) return false
    }
    if (filterMime) {
      const ct = (tx.responseContentType || '').toLowerCase()
      if (filterMime === 'html' && !ct.includes('html')) return false
      if (filterMime === 'json' && !ct.includes('json')) return false
      if (filterMime === 'xml' && !ct.includes('xml')) return false
      if (filterMime === 'js' && !ct.includes('javascript')) return false
      if (filterMime === 'css' && !ct.includes('css')) return false
      if (filterMime === 'image' && !ct.includes('image')) return false
    }
    if (filterHost && !tx.host?.toLowerCase().includes(filterHost.toLowerCase())) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      return (
        tx.host?.toLowerCase().includes(q) ||
        tx.path?.toLowerCase().includes(q) ||
        tx.url?.toLowerCase().includes(q) ||
        tx.method?.toLowerCase().includes(q)
      )
    }
    return true
  })

  const sorted = [...filtered].sort((a, b) => {
    const aVal = a[sortBy]
    const bVal = b[sortBy]
    if (aVal == null && bVal == null) return 0
    if (aVal == null) return 1
    if (bVal == null) return -1
    const cmp = typeof aVal === 'number' && typeof bVal === 'number'
      ? aVal - bVal
      : String(aVal).localeCompare(String(bVal))
    return sortDir === 'asc' ? cmp : -cmp
  })

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    else { setSortBy(key); setSortDir('desc') }
  }

  const handleSelect = (id: string) => {
    setSelectedId(id)
    setShowDetail(true)
  }

  const handleClear = async () => {
    await window.omega.history.clear()
    setTransactions([])
    setSelectedId(null)
    setShowDetail(false)
  }

  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query)
    if (query.length > 2) {
      const result = await window.omega.history.search(query)
      if (result.success && result.data) {
        const items = (Array.isArray(result.data) ? result.data : []) as HttpTransaction[]
        if (items.length > 0) {
          setTransactions(prev => {
            const ids = new Set(prev.map(t => t.id))
            const newItems = items.filter(t => !ids.has(t.id))
            return [...prev, ...newItems]
          })
        }
      }
    }
  }, [])

  const sendToRepeater = (tx: HttpTransaction) => {
    setCurrentView('repeater')
  }

  const sendToIntruder = (tx: HttpTransaction) => {
    setCurrentView('intruder')
  }

  const params = selected ? extractParams(selected.url) : []
  const requestTabs: { key: DetailTab; label: string }[] = [
    { key: 'request-raw', label: 'Raw' },
    { key: 'request-headers', label: 'Headers' },
    { key: 'request-params', label: `Params${params.length > 0 ? ` (${params.length})` : ''}` }
  ]
  const responseTabs: { key: DetailTab; label: string }[] = [
    { key: 'response-raw', label: 'Raw' },
    { key: 'response-headers', label: 'Headers' },
    { key: 'response-body', label: 'Body' }
  ]

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-surface-1">
        <h1 className="text-xs font-semibold text-text-primary uppercase tracking-wider">HTTP History</h1>
        <div className="w-px h-4 bg-border mx-1" />

        <div className="flex-1 max-w-xs relative">
          <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Filter host, path, method..."
            className="w-full pl-7 pr-3 py-1 bg-surface-2 border border-border rounded text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={filterMethod}
          onChange={(e) => setFilterMethod(e.target.value)}
          className="px-2 py-1 bg-surface-2 border border-border rounded text-2xs text-text-secondary focus:outline-none"
        >
          <option value="">All Methods</option>
          {['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(m => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-2 py-1 bg-surface-2 border border-border rounded text-2xs text-text-secondary focus:outline-none"
        >
          <option value="">All Status</option>
          <option value="1xx">1xx</option>
          <option value="2xx">2xx</option>
          <option value="3xx">3xx</option>
          <option value="4xx">4xx</option>
          <option value="5xx">5xx</option>
        </select>

        <select
          value={filterMime}
          onChange={(e) => setFilterMime(e.target.value)}
          className="px-2 py-1 bg-surface-2 border border-border rounded text-2xs text-text-secondary focus:outline-none"
        >
          <option value="">All MIME</option>
          <option value="html">HTML</option>
          <option value="json">JSON</option>
          <option value="xml">XML</option>
          <option value="js">JavaScript</option>
          <option value="css">CSS</option>
          <option value="image">Image</option>
        </select>

        <button
          onClick={() => setShowFilters(!showFilters)}
          className={cn('flex items-center gap-1 px-2 py-1 rounded text-2xs', showFilters ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}
        >
          <Filter size={11} />
          Filters
          {activeFilterCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-accent text-white text-2xs flex items-center justify-center">{activeFilterCount}</span>
          )}
        </button>

        {activeFilterCount > 0 && (
          <button onClick={clearFilters} className="text-2xs text-red-400 hover:text-red-300">Clear</button>
        )}

        <div className="flex-1" />

        <span className="text-2xs text-text-muted">{sorted.length} items</span>
        <div className="w-px h-4 bg-border" />

        <button onClick={handleClear} className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-red-400" title="Clear History">
          <Trash2 size={13} />
        </button>
        <button className="p-1 rounded hover:bg-surface-2 text-text-muted" title="Export">
          <Download size={13} />
        </button>
      </div>

      {/* Extended filter bar */}
      {showFilters && (
        <div className="flex items-center gap-3 px-3 py-1.5 border-b border-border bg-surface-2">
          <label className="text-2xs text-text-muted">Host:</label>
          <input value={filterHost} onChange={(e) => setFilterHost(e.target.value)} placeholder="Filter by host..."
            className="w-40 px-2 py-0.5 bg-surface-1 border border-border rounded text-2xs text-text-primary focus:outline-none focus:border-accent" />
        </div>
      )}

      {/* Table + Detail split */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Table */}
        <div className={cn('flex flex-col overflow-hidden', showDetail ? 'h-1/2' : 'flex-1')}>
          {/* Column headers */}
          <div className="flex items-center bg-surface-2 border-b border-border px-3 py-1 text-2xs font-medium text-text-muted select-none">
            {COLUMNS.map((col) => (
              <button
                key={col.key}
                onClick={() => toggleSort(col.key)}
                className={cn('flex items-center gap-0.5 hover:text-text-secondary', col.width)}
              >
                {col.label}
                {sortBy === col.key && (
                  sortDir === 'asc' ? <ArrowUp size={9} /> : <ArrowDown size={9} />
                )}
              </button>
            ))}
          </div>

          {/* Rows */}
          <div ref={tableRef} className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center h-full text-text-muted text-xs">Loading...</div>
            ) : sorted.length === 0 ? (
              <div className="flex items-center justify-center h-full text-text-muted text-xs">
                No HTTP traffic captured. Start the proxy and browse a target.
              </div>
            ) : (
              sorted.map((tx, i) => (
                <div
                  key={tx.id}
                  onClick={() => handleSelect(tx.id)}
                  className={cn(
                    'flex items-center px-3 py-1 text-xs cursor-pointer border-b border-border/50 hover:bg-surface-2/60 transition-colors group',
                    selectedId === tx.id && 'bg-accent/10 hover:bg-accent/15'
                  )}
                  style={highlights[tx.id] ? { borderLeftWidth: 3, borderLeftColor: highlights[tx.id] } : undefined}
                >
                  <span className="w-12 text-text-muted font-mono text-2xs flex items-center gap-1">
                    {i + 1}
                    <span className="hidden group-hover:flex items-center gap-0.5">
                      {HIGHLIGHT_COLORS.map(c => (
                        <button key={c} onClick={(e) => { e.stopPropagation(); toggleHighlight(tx.id, c) }}
                          className="w-2 h-2 rounded-full hover:scale-150 transition-transform" style={{ background: c, opacity: highlights[tx.id] === c ? 1 : 0.4 }} />
                      ))}
                    </span>
                  </span>
                  <span className="w-44 text-text-primary truncate font-mono text-2xs">{tx.host}</span>
                  <span className={cn('w-16 font-mono font-bold text-2xs', methodColor(tx.method))}>{tx.method}</span>
                  <span className="flex-1 text-text-secondary truncate font-mono text-2xs">{tx.path}</span>
                  <span className={cn('w-16 font-mono font-bold text-2xs', statusColor(tx.responseStatusCode))}>
                    {tx.responseStatusCode || '...'}
                  </span>
                  <span className="w-28 text-text-muted truncate text-2xs">{tx.responseContentType || '-'}</span>
                  <span className="w-20 text-text-muted font-mono text-2xs">
                    {tx.responseLength != null ? tx.responseLength.toLocaleString() : '-'}
                  </span>
                  <span className="w-16 text-text-muted font-mono text-2xs">
                    {tx.duration != null ? `${tx.duration}ms` : '-'}
                  </span>
                  <span className="w-20 text-text-muted text-2xs">
                    {new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="w-6 flex justify-center">
                    {notes[tx.id] ? (
                      <MessageSquare size={10} className="text-accent" title={notes[tx.id]} />
                    ) : (
                      <button onClick={(e) => { e.stopPropagation(); setEditingNote(tx.id); setNoteText(notes[tx.id] || '') }}
                        className="hidden group-hover:block text-text-muted hover:text-accent"><MessageSquare size={10} /></button>
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Detail Panel */}
        {showDetail && selected && (
          <div className="h-1/2 border-t border-border flex flex-col overflow-hidden">
            {/* Detail header */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-1 border-b border-border">
              <span className={cn('text-xs font-mono font-bold', methodColor(selected.method))}>{selected.method}</span>
              <span className="text-xs font-mono text-text-primary truncate flex-1">{selected.url}</span>
              {selected.responseStatusCode && (
                <span className={cn('text-xs font-mono font-bold', statusColor(selected.responseStatusCode))}>
                  {selected.responseStatusCode}
                </span>
              )}
              {selected.duration != null && (
                <span className="text-2xs text-text-muted">{selected.duration}ms</span>
              )}
              <div className="w-px h-4 bg-border" />
              <button
                onClick={() => sendToRepeater(selected)}
                className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-accent" title="Send to Repeater"
              >
                <Repeat2 size={13} />
              </button>
              <button
                onClick={() => sendToIntruder(selected)}
                className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-accent" title="Send to Intruder"
              >
                <Zap size={13} />
              </button>
              <button
                onClick={() => { setShowDetail(false); setSelectedId(null) }}
                className="p-1 rounded hover:bg-surface-2 text-text-muted"
              >
                <X size={13} />
              </button>
            </div>

            {/* Request / Response split */}
            <div className="flex-1 grid grid-cols-2 divide-x divide-border overflow-hidden">
              {/* Request pane */}
              <div className="flex flex-col overflow-hidden">
                <div className="flex border-b border-border bg-surface-1">
                  {requestTabs.map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => setDetailTab(tab.key)}
                      className={cn(
                        'px-3 py-1 text-2xs font-medium border-b-2 transition-colors',
                        detailTab === tab.key
                          ? 'border-accent text-accent'
                          : 'border-transparent text-text-muted hover:text-text-secondary'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-auto p-3">
                  {detailTab === 'request-raw' && (
                    <pre className="font-mono text-2xs text-text-secondary whitespace-pre-wrap leading-relaxed">
                      {buildRawRequest(selected)}
                    </pre>
                  )}
                  {detailTab === 'request-headers' && (
                    <div className="space-y-0.5">
                      {selected.requestHeaders && Object.entries(selected.requestHeaders).map(([k, v]) => (
                        <div key={k} className="flex gap-2 text-2xs font-mono">
                          <span className="text-accent font-medium shrink-0">{k}:</span>
                          <span className="text-text-secondary break-all">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {detailTab === 'request-params' && (
                    params.length > 0 ? (
                      <table className="w-full text-2xs font-mono">
                        <thead>
                          <tr className="text-text-muted border-b border-border">
                            <th className="text-left py-1 pr-4 font-medium">Name</th>
                            <th className="text-left py-1 font-medium">Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {params.map(([k, v], i) => (
                            <tr key={i} className="border-b border-border/50">
                              <td className="py-1 pr-4 text-accent">{decodeURIComponent(k)}</td>
                              <td className="py-1 text-text-secondary break-all">{decodeURIComponent(v)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <span className="text-2xs text-text-muted">No query parameters</span>
                    )
                  )}
                </div>
              </div>

              {/* Response pane */}
              <div className="flex flex-col overflow-hidden">
                <div className="flex border-b border-border bg-surface-1">
                  {responseTabs.map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => setDetailTab(tab.key)}
                      className={cn(
                        'px-3 py-1 text-2xs font-medium border-b-2 transition-colors',
                        detailTab === tab.key
                          ? 'border-accent text-accent'
                          : 'border-transparent text-text-muted hover:text-text-secondary'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-auto p-3">
                  {detailTab === 'response-raw' && (
                    <pre className="font-mono text-2xs text-text-secondary whitespace-pre-wrap leading-relaxed">
                      {buildRawResponse(selected)}
                    </pre>
                  )}
                  {detailTab === 'response-headers' && (
                    <div className="space-y-0.5">
                      {selected.responseHeaders ? Object.entries(selected.responseHeaders).map(([k, v]) => (
                        <div key={k} className="flex gap-2 text-2xs font-mono">
                          <span className="text-accent font-medium shrink-0">{k}:</span>
                          <span className="text-text-secondary break-all">{v}</span>
                        </div>
                      )) : (
                        <span className="text-2xs text-text-muted">No response headers</span>
                      )}
                    </div>
                  )}
                  {detailTab === 'response-body' && (
                    <pre className="font-mono text-2xs text-text-secondary whitespace-pre-wrap leading-relaxed">
                      {selected.responseBody || '(Empty body)'}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Note editing modal */}
      {editingNote && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onClick={() => setEditingNote(null)}>
          <div className="bg-surface-0 border border-border rounded-lg w-96 p-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-xs font-semibold text-text-primary mb-2">Add Note</h3>
            <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} autoFocus placeholder="Add a note for this request..."
              className="w-full h-20 p-2 bg-surface-2 border border-border rounded-md text-xs text-text-primary resize-none focus:outline-none focus:border-accent" />
            <div className="flex justify-end gap-2 mt-2">
              <button onClick={() => setEditingNote(null)} className="px-3 py-1 text-xs text-text-muted hover:text-text-secondary">Cancel</button>
              <button onClick={() => saveNote(editingNote)} className="px-3 py-1 bg-accent hover:bg-accent-hover text-white rounded text-xs">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
