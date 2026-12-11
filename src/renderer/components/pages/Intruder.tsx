import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Play, Square, Settings, Plus, Trash2, ArrowUpDown, Upload, RotateCcw } from 'lucide-react'
import { cn } from '../../lib/utils'
import { IpcChannels } from '../../../shared/types/ipc'
import type { IntruderAttackType } from '../../../shared/types/models'

interface IntruderResult {
  index: number
  payload: string
  payloads: string[]
  statusCode: number | null
  responseLength: number | null
  duration: number | null
  error: string | null
  grepMatches: string[]
}

interface IntruderProgress {
  attackId: string
  status: 'running' | 'completed' | 'cancelled' | 'error'
  total: number
  completed: number
  errors: number
  elapsedMs: number
}

type SortKey = 'index' | 'payload' | 'statusCode' | 'responseLength' | 'duration'

export function Intruder() {
  const [attackType, setAttackType] = useState<IntruderAttackType>('sniper')
  const [requestTemplate, setRequestTemplate] = useState(
    'GET /api/users/§1§ HTTP/1.1\nHost: example.com\nAccept: */*'
  )
  const [baseUrl, setBaseUrl] = useState('https://example.com')
  const [payloads, setPayloads] = useState('admin\ntest\nuser\nguest\nroot\ninfo\napi')
  const [concurrency, setConcurrency] = useState(10)
  const [throttleMs, setThrottleMs] = useState(0)
  const [maxRequests, setMaxRequests] = useState(10000)
  const [followRedirects, setFollowRedirects] = useState(false)
  const [grepPatterns, setGrepPatterns] = useState('')

  const [attackId, setAttackId] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<IntruderResult[]>([])
  const [progress, setProgress] = useState<IntruderProgress | null>(null)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)

  const [activePanel, setActivePanel] = useState<'positions' | 'payloads' | 'options' | 'results'>('positions')
  const [sortKey, setSortKey] = useState<SortKey>('index')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const templateRef = useRef<HTMLTextAreaElement>(null)

  const attackTypes: { value: IntruderAttackType; label: string; desc: string }[] = [
    { value: 'sniper', label: 'Sniper', desc: 'Single payload set, one position at a time' },
    { value: 'battering-ram', label: 'Battering Ram', desc: 'Same payload in all positions' },
    { value: 'pitchfork', label: 'Pitchfork', desc: 'Different payload set per position, parallel' },
    { value: 'cluster-bomb', label: 'Cluster Bomb', desc: 'All combinations of payload sets' }
  ]

  useEffect(() => {
    const unsubResult = window.omega.on(IpcChannels.EVENT_INTRUDER_RESULT, (data: any) => {
      if (data?.result) {
        setResults(prev => [...prev, data.result])
      }
    })
    const unsubProgress = window.omega.on(IpcChannels.EVENT_INTRUDER_PROGRESS, (data: any) => {
      setProgress(data)
      if (data?.status === 'completed' || data?.status === 'cancelled' || data?.status === 'error') {
        setRunning(false)
      }
    })
    return () => { unsubResult(); unsubProgress() }
  }, [])

  const startAttack = async () => {
    const payloadList = payloads.split('\n').filter(Boolean)
    if (payloadList.length === 0) return

    setResults([])
    setSelectedIndex(null)
    setProgress(null)
    setActivePanel('results')

    const config = {
      attackType,
      requestTemplate,
      baseUrl,
      payloadSets: [{ items: payloadList, prefix: '', suffix: '', encoding: 'none' }],
      concurrency,
      throttleMs,
      maxRequests,
      followRedirects,
      grepPatterns: grepPatterns.split('\n').filter(Boolean)
    }

    const result = await window.omega.intruder.start(config)
    if (result.success && result.data) {
      setAttackId((result.data as any).attackId)
      setRunning(true)
    }
  }

  const stopAttack = async () => {
    if (attackId) {
      await window.omega.intruder.stop(attackId)
      setRunning(false)
    }
  }

  const addPositionMarker = () => {
    const el = templateRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const text = requestTemplate
    if (start !== end) {
      const newText = text.slice(0, start) + '§' + text.slice(start, end) + '§' + text.slice(end)
      setRequestTemplate(newText)
    } else {
      const newText = text.slice(0, start) + '§§' + text.slice(start)
      setRequestTemplate(newText)
      setTimeout(() => { el.selectionStart = el.selectionEnd = start + 1 }, 0)
    }
  }

  const clearPositions = () => {
    setRequestTemplate(requestTemplate.replace(/§/g, ''))
  }

  const toggleSort = useCallback((key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }, [sortKey])

  const sortedResults = [...results].sort((a, b) => {
    const av = a[sortKey] ?? -1
    const bv = b[sortKey] ?? -1
    if (av < bv) return sortDir === 'asc' ? -1 : 1
    if (av > bv) return sortDir === 'asc' ? 1 : -1
    return 0
  })

  const selectedResult = results.find(r => r.index === selectedIndex)
  const payloadCount = payloads.split('\n').filter(Boolean).length
  const positionCount = (requestTemplate.match(/§/g) || []).length / 2
  const rate = progress && progress.elapsedMs > 0 ? (progress.completed / (progress.elapsedMs / 1000)).toFixed(1) : '0'

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Intruder</h1>
        <select
          value={attackType}
          onChange={(e) => setAttackType(e.target.value as IntruderAttackType)}
          className="px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent"
        >
          {attackTypes.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <span className="text-2xs text-text-muted">{attackTypes.find(t => t.value === attackType)?.desc}</span>
        <div className="flex-1" />

        {running && progress && (
          <div className="flex items-center gap-3 text-2xs text-text-muted mr-4">
            <span>{progress.completed}/{progress.total}</span>
            <span>{progress.errors} errors</span>
            <span>{rate} req/s</span>
            <span>{(progress.elapsedMs / 1000).toFixed(1)}s</span>
          </div>
        )}

        <button
          onClick={running ? stopAttack : startAttack}
          disabled={!running && payloadCount === 0}
          className={cn(
            'flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-colors',
            running
              ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
              : 'bg-accent hover:bg-accent-hover text-white disabled:opacity-40'
          )}
        >
          {running ? <><Square size={12} /> Stop</> : <><Play size={12} /> Start Attack</>}
        </button>
      </div>

      {/* Panel Tabs */}
      <div className="flex border-b border-border bg-surface-1">
        {(['positions', 'payloads', 'options', 'results'] as const).map(panel => (
          <button
            key={panel}
            onClick={() => setActivePanel(panel)}
            className={cn(
              'px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize',
              activePanel === panel
                ? 'border-accent text-accent'
                : 'border-transparent text-text-muted hover:text-text-secondary'
            )}
          >
            {panel}
            {panel === 'results' && results.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-2xs rounded-full bg-surface-2">{results.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Panel Content */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activePanel === 'positions' && (
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
              <span className="text-xs text-text-secondary">Mark positions with § delimiters.</span>
              <div className="flex-1" />
              <label className="text-xs text-text-muted">Base URL:</label>
              <input
                value={baseUrl}
                onChange={e => setBaseUrl(e.target.value)}
                className="w-64 px-2 py-1 bg-surface-2 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                placeholder="https://target.com"
              />
              <button onClick={addPositionMarker} className="px-2 py-1 bg-accent/20 text-accent rounded text-xs hover:bg-accent/30">§ Add §</button>
              <button onClick={clearPositions} className="px-2 py-1 bg-surface-2 text-text-muted rounded text-xs hover:bg-surface-3">Clear §</button>
              <span className="text-2xs text-text-muted">{positionCount} positions</span>
            </div>
            <textarea
              ref={templateRef}
              value={requestTemplate}
              onChange={e => setRequestTemplate(e.target.value)}
              className="flex-1 p-4 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none"
              spellCheck={false}
            />
          </div>
        )}

        {activePanel === 'payloads' && (
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
              <span className="text-xs text-text-secondary">One payload per line.</span>
              <div className="flex-1" />
              <button onClick={() => setPayloads('')} className="flex items-center gap-1 px-2 py-1 bg-surface-2 text-text-muted rounded text-xs hover:bg-surface-3">
                <Trash2 size={10} /> Clear
              </button>
              <span className="text-2xs text-text-muted">{payloadCount} payloads</span>
            </div>
            <textarea
              value={payloads}
              onChange={e => setPayloads(e.target.value)}
              placeholder="Enter payloads, one per line..."
              className="flex-1 p-4 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none"
              spellCheck={false}
            />
          </div>
        )}

        {activePanel === 'options' && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-lg space-y-4">
              <h3 className="text-xs font-semibold text-text-primary">Attack Options</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Concurrency</label>
                  <input type="number" value={concurrency} onChange={e => setConcurrency(+e.target.value || 1)} min={1} max={100}
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent" />
                </div>
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Throttle (ms)</label>
                  <input type="number" value={throttleMs} onChange={e => setThrottleMs(+e.target.value || 0)} min={0}
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent" />
                </div>
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Max Requests</label>
                  <input type="number" value={maxRequests} onChange={e => setMaxRequests(+e.target.value || 1000)} min={1}
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent" />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input type="checkbox" checked={followRedirects} onChange={e => setFollowRedirects(e.target.checked)} id="followRedirects" className="rounded border-border" />
                  <label htmlFor="followRedirects" className="text-xs text-text-secondary">Follow Redirects</label>
                </div>
              </div>
              <div>
                <label className="block text-2xs text-text-muted mb-1">Grep Patterns (one per line)</label>
                <textarea value={grepPatterns} onChange={e => setGrepPatterns(e.target.value)} rows={4}
                  placeholder="error\nadmin\npassword"
                  className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent resize-none" spellCheck={false} />
              </div>
            </div>
          </div>
        )}

        {activePanel === 'results' && (
          <div className="flex flex-col h-full">
            {/* Progress bar */}
            {running && progress && (
              <div className="px-3 py-2 border-b border-border bg-surface-1">
                <div className="w-full h-1.5 bg-surface-3 rounded-full overflow-hidden">
                  <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${progress.total > 0 ? (progress.completed / progress.total * 100) : 0}%` }} />
                </div>
              </div>
            )}

            {/* Table header */}
            <div className="flex items-center bg-surface-2 border-b border-border px-3 py-1.5 text-2xs font-medium text-text-muted">
              {([
                ['index', '#', 'w-14'],
                ['payload', 'Payload', 'flex-1'],
                ['statusCode', 'Status', 'w-20'],
                ['responseLength', 'Length', 'w-20'],
                ['duration', 'Time', 'w-20']
              ] as [SortKey, string, string][]).map(([key, label, w]) => (
                <button key={key} onClick={() => toggleSort(key)}
                  className={cn('flex items-center gap-1 hover:text-text-secondary', w)}>
                  {label} {sortKey === key && <ArrowUpDown size={10} />}
                </button>
              ))}
              <span className="w-16">Error</span>
              <span className="w-16">Grep</span>
            </div>

            {/* Results rows */}
            <div className="flex-1 overflow-y-auto">
              {sortedResults.length === 0 ? (
                <div className="flex items-center justify-center h-full text-text-muted text-sm">
                  {running ? 'Attack running, waiting for results...' : 'No results. Configure positions and payloads, then start the attack.'}
                </div>
              ) : sortedResults.map(r => (
                <div
                  key={r.index}
                  onClick={() => setSelectedIndex(r.index)}
                  className={cn(
                    'flex items-center px-3 py-1 text-xs cursor-pointer border-b border-border-muted hover:bg-surface-2 transition-colors',
                    selectedIndex === r.index && 'bg-accent-muted'
                  )}
                >
                  <span className="w-14 text-text-muted font-mono">{r.index}</span>
                  <span className="flex-1 text-text-primary font-mono truncate">{r.payload}</span>
                  <span className={cn('w-20 font-mono font-bold',
                    r.statusCode && r.statusCode < 300 ? 'text-green-400' :
                    r.statusCode && r.statusCode < 400 ? 'text-blue-400' :
                    r.statusCode && r.statusCode < 500 ? 'text-orange-400' :
                    r.statusCode ? 'text-red-400' : 'text-text-muted'
                  )}>{r.statusCode || '-'}</span>
                  <span className="w-20 text-text-muted font-mono">{r.responseLength ?? '-'}</span>
                  <span className="w-20 text-text-muted font-mono">{r.duration ? `${r.duration}ms` : '-'}</span>
                  <span className="w-16 text-red-400 text-2xs truncate">{r.error || ''}</span>
                  <span className="w-16 text-yellow-400 text-2xs truncate">{r.grepMatches?.length ? r.grepMatches.join(', ') : ''}</span>
                </div>
              ))}
            </div>

            {/* Detail panel */}
            {selectedResult && (
              <div className="h-48 border-t border-border bg-surface-1 overflow-y-auto p-3">
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-xs font-semibold text-text-primary">Result #{selectedResult.index}</span>
                  <span className="text-xs font-mono text-text-secondary">{selectedResult.payload}</span>
                  {selectedResult.statusCode && (
                    <span className={cn('text-xs font-mono font-bold',
                      selectedResult.statusCode < 300 ? 'text-green-400' : selectedResult.statusCode < 500 ? 'text-orange-400' : 'text-red-400'
                    )}>{selectedResult.statusCode}</span>
                  )}
                  {selectedResult.error && <span className="text-xs text-red-400">{selectedResult.error}</span>}
                </div>
                {selectedResult.grepMatches?.length > 0 && (
                  <div className="text-2xs text-yellow-400 mb-2">Grep matches: {selectedResult.grepMatches.join(', ')}</div>
                )}
                <div className="text-2xs text-text-muted">
                  Duration: {selectedResult.duration ?? '-'}ms | Length: {selectedResult.responseLength ?? '-'} bytes
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
