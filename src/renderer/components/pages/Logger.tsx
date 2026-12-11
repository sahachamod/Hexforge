import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Search, Filter, Download, Trash2, ArrowUpDown } from 'lucide-react'
import { cn } from '../../lib/utils'

interface LogEntry {
  id: string
  timestamp: string
  source: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  details?: string
}

const LEVEL_STYLES = {
  info: 'text-blue-400',
  warn: 'text-yellow-400',
  error: 'text-red-400',
  debug: 'text-text-muted'
}

let logCounter = 0

export function Logger() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [filterLevel, setFilterLevel] = useState<string>('all')
  const [filterSource, setFilterSource] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const addEntry = useCallback((source: string, level: LogEntry['level'], message: string, details?: string) => {
    const entry: LogEntry = {
      id: `log-${++logCounter}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 23),
      source,
      level,
      message,
      details
    }
    setEntries(prev => {
      const next = [...prev, entry]
      return next.length > 5000 ? next.slice(-5000) : next
    })
  }, [])

  useEffect(() => {
    addEntry('system', 'info', 'Logger started')

    const unsubs = [
      window.omega.on('event:proxy-request', (data: any) => {
        addEntry('proxy', 'info', `${data?.method || 'REQ'} ${data?.url || data?.host || ''}`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:proxy-response', (data: any) => {
        addEntry('proxy', 'debug', `Response ${data?.statusCode || '?'} for ${data?.url || ''}`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:proxy-status', (data: any) => {
        addEntry('proxy', 'info', `Proxy status: ${data?.running ? 'running' : 'stopped'}`)
      }),
      window.omega.on('event:intercepted-request', (data: any) => {
        addEntry('proxy', 'warn', `Intercepted: ${data?.method || ''} ${data?.url || ''}`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:scan-progress', (data: any) => {
        addEntry('scanner', 'info', `Scan ${data?.status || 'progress'}: ${data?.urlsScanned || 0} URLs scanned`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:scan-finding', (data: any) => {
        addEntry('scanner', 'warn', `Finding: [${data?.severity || 'info'}] ${data?.title || 'Unknown'}`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:intruder-progress', (data: any) => {
        addEntry('intruder', 'info', `Attack progress: ${data?.completed || 0}/${data?.total || '?'}`)
      }),
      window.omega.on('event:intruder-result', (data: any) => {
        addEntry('intruder', 'debug', `Result: ${data?.statusCode || '?'} — ${data?.payload || ''}`, JSON.stringify(data, null, 2))
      }),
      window.omega.on('event:notification', (data: any) => {
        addEntry('system', data?.level || 'info', data?.message || 'Notification', data?.details)
      })
    ]

    return () => { unsubs.forEach(u => u()) }
  }, [addEntry])

  const filtered = entries.filter((e) => {
    if (filterLevel !== 'all' && e.level !== filterLevel) return false
    if (filterSource !== 'all' && e.source !== filterSource) return false
    if (searchQuery && !e.message.toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  })

  const selected = entries.find((e) => e.id === selectedId)

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Logger</h1>
        <div className="flex-1 max-w-sm relative ml-4">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter logs..."
            className="w-full pl-8 pr-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          />
        </div>
        <select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value)}
          className="px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All Levels</option>
          <option value="info">Info</option>
          <option value="warn">Warning</option>
          <option value="error">Error</option>
          <option value="debug">Debug</option>
        </select>
        <select
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          className="px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All Sources</option>
          <option value="proxy">Proxy</option>
          <option value="scanner">Scanner</option>
          <option value="intruder">Intruder</option>
          <option value="repeater">Repeater</option>
          <option value="crawler">Crawler</option>
        </select>
        <button className="p-1.5 rounded hover:bg-surface-2 text-text-muted" title="Export">
          <Download size={14} />
        </button>
        <button onClick={() => setEntries([])} className="p-1.5 rounded hover:bg-surface-2 text-text-muted" title="Clear">
          <Trash2 size={14} />
        </button>
      </div>

      {/* Table Header */}
      <div className="flex items-center bg-surface-2 border-b border-border px-3 py-1.5 text-2xs font-medium text-text-muted">
        <span className="w-36">Timestamp</span>
        <span className="w-20">Source</span>
        <span className="w-16">Level</span>
        <span className="flex-1">Message</span>
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex items-center justify-center h-full text-text-muted text-sm">
            No log entries. Activity from proxy, scanner, and other engines will appear here.
          </div>
        ) : (
          filtered.map((entry) => (
            <div
              key={entry.id}
              onClick={() => setSelectedId(entry.id)}
              className={cn(
                'flex items-center px-3 py-1 text-xs cursor-pointer border-b border-border-muted hover:bg-surface-2 transition-colors',
                selectedId === entry.id && 'bg-accent-muted'
              )}
            >
              <span className="w-36 text-text-muted font-mono text-2xs">{entry.timestamp}</span>
              <span className="w-20 text-text-secondary">{entry.source}</span>
              <span className={cn('w-16 font-medium uppercase text-2xs', LEVEL_STYLES[entry.level])}>{entry.level}</span>
              <span className="flex-1 text-text-primary truncate">{entry.message}</span>
            </div>
          ))
        )}
      </div>

      {/* Detail */}
      {selected && (
        <div className="h-40 border-t border-border bg-surface-1 p-3 overflow-y-auto">
          <div className="text-xs text-text-muted mb-1">{selected.timestamp} &middot; {selected.source} &middot; {selected.level}</div>
          <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap">{selected.message}{selected.details ? '\n\n' + selected.details : ''}</pre>
        </div>
      )}
    </div>
  )
}
