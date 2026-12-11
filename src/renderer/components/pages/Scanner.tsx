import React, { useState, useEffect } from 'react'
import { Play, Square, Pause, AlertTriangle, CheckCircle2, Clock, Shield, Info, ChevronDown, ChevronRight, Filter } from 'lucide-react'
import { cn } from '../../lib/utils'
import { IpcChannels } from '../../../shared/types/ipc'
import { useAppStore } from '../../stores/app-store'

interface ScanProgress {
  scanId: string
  status: 'queued' | 'running' | 'paused' | 'completed' | 'cancelled' | 'error'
  totalChecks: number
  completedChecks: number
  findingsCount: number
  startedAt: string
  elapsedMs: number
  currentRule?: string
  error?: string
}

interface ScanFinding {
  scanId: string
  findingId: string
  rule: string
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  confidence: 'certain' | 'firm' | 'tentative'
  affectedUrl: string
  parameter?: string
  description: string
  evidence?: string
  remediation?: string
  found: boolean
}

const SEVERITY_CONFIG = {
  critical: { color: 'text-red-500', bg: 'bg-red-500/20', label: 'Critical' },
  high:     { color: 'text-orange-400', bg: 'bg-orange-400/20', label: 'High' },
  medium:   { color: 'text-yellow-400', bg: 'bg-yellow-400/20', label: 'Medium' },
  low:      { color: 'text-blue-400', bg: 'bg-blue-400/20', label: 'Low' },
  info:     { color: 'text-slate-400', bg: 'bg-slate-400/20', label: 'Info' }
}

const CATEGORIES = [
  { id: 'sqli', label: 'SQL Injection' },
  { id: 'xss', label: 'Cross-Site Scripting' },
  { id: 'ssrf', label: 'Server-Side Request Forgery' },
  { id: 'traversal', label: 'Path Traversal' },
  { id: 'cmdi', label: 'Command Injection' },
  { id: 'ssti', label: 'Template Injection' },
  { id: 'xxe', label: 'XML External Entity' },
  { id: 'redirect', label: 'Open Redirect' },
  { id: 'cors', label: 'CORS Misconfiguration' },
  { id: 'headers', label: 'Security Headers' },
  { id: 'cookies', label: 'Cookie Security' },
  { id: 'info', label: 'Information Disclosure' }
]

export function Scanner() {
  const { activeProject } = useAppStore()
  const [scanType, setScanType] = useState<'passive' | 'active' | 'full'>('passive')
  const [targetUrl, setTargetUrl] = useState('')
  const [enabledCategories, setEnabledCategories] = useState<Set<string>>(new Set(CATEGORIES.map(c => c.id)))
  const [concurrency, setConcurrency] = useState(5)
  const [maxRequests, setMaxRequests] = useState(10000)

  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [findings, setFindings] = useState<ScanFinding[]>([])
  const [selectedFinding, setSelectedFinding] = useState<ScanFinding | null>(null)
  const [severityFilter, setSeverityFilter] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'config' | 'findings'>('config')

  useEffect(() => {
    const unsubProgress = window.omega.on(IpcChannels.EVENT_SCAN_PROGRESS, (data: any) => {
      setProgress(data)
      if (data?.status === 'completed' || data?.status === 'cancelled' || data?.status === 'error') {
        setRunning(false)
      }
    })
    const unsubFinding = window.omega.on(IpcChannels.EVENT_SCAN_FINDING, (data: any) => {
      if (data) {
        setFindings(prev => [...prev, data])
      }
    })
    return () => { unsubProgress(); unsubFinding() }
  }, [])

  const startScan = async () => {
    setFindings([])
    setSelectedFinding(null)
    setProgress(null)
    setActiveTab('findings')

    const config = {
      projectId: activeProject?.id || '',
      targetUrl,
      scanType,
      checkCategories: Array.from(enabledCategories),
      concurrency,
      maxRequests
    }

    const result = await window.omega.scanner.start(config)
    if (result.success) {
      setRunning(true)
    }
  }

  const stopScan = async () => {
    await window.omega.scanner.stop()
    setRunning(false)
  }

  const toggleCategory = (id: string) => {
    setEnabledCategories(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const sevCounts = findings.reduce((acc, f) => {
    acc[f.severity] = (acc[f.severity] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  const filteredFindings = severityFilter
    ? findings.filter(f => f.severity === severityFilter)
    : findings

  const progressPct = progress && progress.totalChecks > 0
    ? Math.round((progress.completedChecks / progress.totalChecks) * 100) : 0

  const elapsed = progress ? (progress.elapsedMs / 1000).toFixed(1) : '0'

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Scanner</h1>
        <div className="flex-1" />

        {running && progress && (
          <div className="flex items-center gap-3 text-2xs text-text-muted mr-4">
            <span>{progressPct}%</span>
            <span>{progress.findingsCount} findings</span>
            <span>{elapsed}s</span>
            {progress.currentRule && <span className="truncate max-w-40">{progress.currentRule}</span>}
          </div>
        )}

        <button
          onClick={running ? stopScan : startScan}
          disabled={!running && scanType !== 'passive' && !targetUrl}
          className={cn(
            'flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-colors',
            running
              ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
              : 'bg-accent hover:bg-accent-hover text-white disabled:opacity-40'
          )}
        >
          {running ? <><Square size={12} /> Stop Scan</> : <><Play size={12} /> Start Scan</>}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border bg-surface-1">
        {(['config', 'findings'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize',
              activeTab === tab ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-secondary'
            )}
          >
            {tab === 'config' ? 'Configuration' : `Findings (${findings.length})`}
          </button>
        ))}
      </div>

      {/* Progress bar */}
      {(running || (progress && progress.status !== 'completed')) && progress && (
        <div className="px-3 py-2 border-b border-border bg-surface-1">
          <div className="flex items-center justify-between mb-1">
            <span className="text-2xs text-text-muted">{progress.currentRule || 'Scanning...'}</span>
            <span className="text-2xs text-text-muted">{progressPct}%</span>
          </div>
          <div className="w-full h-1.5 bg-surface-3 rounded-full overflow-hidden">
            <div className="h-full bg-accent rounded-full transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'config' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="max-w-2xl space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Target URL</label>
                <input
                  type="text"
                  value={targetUrl}
                  onChange={e => setTargetUrl(e.target.value)}
                  placeholder="https://target.example.com"
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Scan Type</label>
                <div className="flex gap-3">
                  {(['passive', 'active', 'full'] as const).map(type => (
                    <button
                      key={type}
                      onClick={() => setScanType(type)}
                      className={cn(
                        'px-4 py-2 rounded-md text-xs font-medium border transition-colors capitalize',
                        scanType === type
                          ? 'border-accent bg-accent-muted text-accent'
                          : 'border-border bg-surface-2 text-text-muted hover:text-text-secondary'
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <p className="text-2xs text-text-muted mt-1.5">
                  {scanType === 'passive' && 'Analyze captured traffic without sending additional requests'}
                  {scanType === 'active' && 'Send test requests to detect vulnerabilities (requires authorization)'}
                  {scanType === 'full' && 'Combined passive and active scanning (requires authorization)'}
                </p>
              </div>

              {scanType !== 'passive' && (
                <div className="p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg">
                  <div className="flex items-center gap-2 text-orange-400 text-xs font-medium mb-1">
                    <AlertTriangle size={14} /> Active Scanning Warning
                  </div>
                  <p className="text-2xs text-text-secondary">
                    Active scanning sends test payloads to the target. Only use on systems you are authorized to test.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Concurrency</label>
                  <input type="number" value={concurrency} onChange={e => setConcurrency(+e.target.value || 1)} min={1} max={50}
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent" />
                </div>
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Max Requests</label>
                  <input type="number" value={maxRequests} onChange={e => setMaxRequests(+e.target.value || 1000)} min={1}
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-2">Check Categories</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {CATEGORIES.map(cat => (
                    <label key={cat.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-surface-2 cursor-pointer">
                      <input type="checkbox" checked={enabledCategories.has(cat.id)} onChange={() => toggleCategory(cat.id)} className="rounded border-border" />
                      <span className="text-xs text-text-secondary">{cat.label}</span>
                    </label>
                  ))}
                </div>
                <div className="flex gap-2 mt-2">
                  <button onClick={() => setEnabledCategories(new Set(CATEGORIES.map(c => c.id)))} className="text-2xs text-accent hover:underline">Select All</button>
                  <button onClick={() => setEnabledCategories(new Set())} className="text-2xs text-accent hover:underline">Deselect All</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'findings' && (
          <div className="flex h-full overflow-hidden">
            {/* Findings list */}
            <div className="flex-1 flex flex-col overflow-hidden border-r border-border">
              {/* Severity filter bar */}
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-surface-1">
                <Filter size={12} className="text-text-muted" />
                <button
                  onClick={() => setSeverityFilter(null)}
                  className={cn('px-2 py-0.5 text-2xs rounded', !severityFilter ? 'bg-accent/20 text-accent' : 'text-text-muted hover:text-text-secondary')}
                >All ({findings.length})</button>
                {(['critical', 'high', 'medium', 'low', 'info'] as const).map(sev => (
                  <button
                    key={sev}
                    onClick={() => setSeverityFilter(sev)}
                    className={cn('px-2 py-0.5 text-2xs rounded', severityFilter === sev ? `${SEVERITY_CONFIG[sev].bg} ${SEVERITY_CONFIG[sev].color}` : 'text-text-muted hover:text-text-secondary')}
                  >{SEVERITY_CONFIG[sev].label} ({sevCounts[sev] || 0})</button>
                ))}
              </div>

              {/* Findings rows */}
              <div className="flex-1 overflow-y-auto">
                {filteredFindings.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-text-muted text-sm">
                    {running ? 'Scanning... findings will appear here.' : 'No findings yet. Run a scan to detect vulnerabilities.'}
                  </div>
                ) : filteredFindings.map((f, i) => {
                  const sev = SEVERITY_CONFIG[f.severity] || SEVERITY_CONFIG.info
                  return (
                    <div
                      key={f.findingId || i}
                      onClick={() => setSelectedFinding(f)}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2 border-b border-border-muted cursor-pointer hover:bg-surface-2 transition-colors',
                        selectedFinding?.findingId === f.findingId && 'bg-accent-muted'
                      )}
                    >
                      <span className={cn('px-1.5 py-0.5 text-2xs font-bold rounded', sev.bg, sev.color)}>{sev.label}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-text-primary font-medium truncate">{f.rule}</div>
                        <div className="text-2xs text-text-muted truncate">{f.affectedUrl}{f.parameter ? ` (${f.parameter})` : ''}</div>
                      </div>
                      <span className="text-2xs text-text-muted">{f.confidence}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Finding detail */}
            <div className="w-96 flex flex-col overflow-y-auto bg-surface-0">
              {selectedFinding ? (
                <div className="p-4 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={cn('px-2 py-0.5 text-xs font-bold rounded',
                        SEVERITY_CONFIG[selectedFinding.severity]?.bg,
                        SEVERITY_CONFIG[selectedFinding.severity]?.color
                      )}>{SEVERITY_CONFIG[selectedFinding.severity]?.label}</span>
                      <span className="text-2xs text-text-muted">{selectedFinding.confidence}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-text-primary">{selectedFinding.rule}</h3>
                  </div>

                  <div>
                    <label className="block text-2xs font-medium text-text-muted mb-1">Affected URL</label>
                    <div className="text-xs font-mono text-text-primary break-all bg-surface-2 px-2 py-1.5 rounded">{selectedFinding.affectedUrl}</div>
                  </div>

                  {selectedFinding.parameter && (
                    <div>
                      <label className="block text-2xs font-medium text-text-muted mb-1">Parameter</label>
                      <div className="text-xs font-mono text-accent">{selectedFinding.parameter}</div>
                    </div>
                  )}

                  {selectedFinding.description && (
                    <div>
                      <label className="block text-2xs font-medium text-text-muted mb-1">Description</label>
                      <p className="text-xs text-text-secondary">{selectedFinding.description}</p>
                    </div>
                  )}

                  {selectedFinding.evidence && (
                    <div>
                      <label className="block text-2xs font-medium text-text-muted mb-1">Evidence</label>
                      <pre className="text-2xs font-mono text-text-secondary bg-surface-2 p-2 rounded whitespace-pre-wrap max-h-40 overflow-y-auto">{selectedFinding.evidence}</pre>
                    </div>
                  )}

                  {selectedFinding.remediation && (
                    <div>
                      <label className="block text-2xs font-medium text-text-muted mb-1">Remediation</label>
                      <p className="text-xs text-text-secondary">{selectedFinding.remediation}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-text-muted text-sm">
                  Select a finding to see details
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
