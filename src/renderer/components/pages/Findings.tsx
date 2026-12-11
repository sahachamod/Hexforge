import React, { useState, useEffect } from 'react'
import {
  AlertTriangle, Plus, Search, Filter, Download,
  ChevronRight, ExternalLink
} from 'lucide-react'
import { cn } from '../../lib/utils'
import type { Finding } from '../../../shared/types/models'

const SEVERITY_CONFIG = {
  critical: { color: 'bg-red-500', text: 'text-red-400', label: 'Critical' },
  high: { color: 'bg-orange-500', text: 'text-orange-400', label: 'High' },
  medium: { color: 'bg-yellow-500', text: 'text-yellow-400', label: 'Medium' },
  low: { color: 'bg-blue-500', text: 'text-blue-400', label: 'Low' },
  info: { color: 'bg-gray-500', text: 'text-gray-400', label: 'Info' }
}

export function Findings() {
  const [findings, setFindings] = useState<Finding[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    loadFindings()
    const unsub = window.omega.on('event:scan-finding', () => { loadFindings() })
    return () => { unsub() }
  }, [])

  async function loadFindings() {
    const result = await window.omega.findings.list()
    if (result.success && result.data) {
      const data = result.data as any
      const items = data.findings || (Array.isArray(data) ? data : [])
      setFindings(items.map((f: any) => ({
        ...f,
        id: f.id,
        title: f.title || '',
        affectedUrl: f.affected_url || f.affectedUrl || '',
        severity: f.severity || 'info',
        description: f.description || '',
        evidence: f.evidence || null,
        remediation: f.remediation || null,
        confidence: f.confidence || 'tentative',
        verificationState: f.verification_state || f.verificationState || 'potential',
        category: f.category || 'General',
        createdAt: f.created_at || f.createdAt || '',
        updatedAt: f.updated_at || f.updatedAt || '',
        projectId: f.project_id || f.projectId || ''
      })))
    }
  }

  const selected = findings.find((f) => f.id === selectedId)

  const severityCounts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
    info: findings.filter((f) => f.severity === 'info').length
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Vulnerabilities</h1>

        <div className="flex items-center gap-2 ml-4">
          {(Object.entries(SEVERITY_CONFIG) as [keyof typeof SEVERITY_CONFIG, typeof SEVERITY_CONFIG[keyof typeof SEVERITY_CONFIG]][]).map(([sev, cfg]) => (
            <div key={sev} className="flex items-center gap-1">
              <div className={cn('w-2 h-2 rounded-full', cfg.color)} />
              <span className="text-2xs text-text-muted">{severityCounts[sev]}</span>
            </div>
          ))}
        </div>

        <div className="flex-1 max-w-sm relative ml-4">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search findings..."
            className="w-full pl-8 pr-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex items-center gap-1">
          <button className="p-1.5 rounded hover:bg-surface-2 text-text-muted" title="Filter">
            <Filter size={14} />
          </button>
          <button className="p-1.5 rounded hover:bg-surface-2 text-text-muted" title="Export">
            <Download size={14} />
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors"
          >
            <Plus size={12} /> New Finding
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* List */}
        <div className="w-96 border-r border-border overflow-y-auto">
          {findings.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-text-muted p-8">
              <AlertTriangle size={32} className="mb-3 opacity-30" />
              <p className="text-sm mb-1">No findings yet</p>
              <p className="text-2xs text-center">Findings will appear here from scanning or manual creation</p>
            </div>
          ) : (
            findings.map((f) => {
              const cfg = SEVERITY_CONFIG[f.severity]
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedId(f.id)}
                  className={cn(
                    'w-full text-left p-3 border-b border-border-muted hover:bg-surface-2 transition-colors',
                    selectedId === f.id && 'bg-accent-muted'
                  )}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div className={cn('w-2 h-2 rounded-full flex-shrink-0', cfg.color)} />
                    <span className="text-xs font-medium text-text-primary truncate">{f.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-2xs text-text-muted ml-4">
                    <span className={cfg.text}>{cfg.label}</span>
                    <span>·</span>
                    <span className="truncate">{f.affectedUrl}</span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Detail */}
        <div className="flex-1 overflow-y-auto">
          {selected ? (
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className={cn('w-3 h-3 rounded-full', SEVERITY_CONFIG[selected.severity].color)} />
                <h2 className="text-lg font-semibold text-text-primary">{selected.title}</h2>
              </div>
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-text-muted">Severity</span>
                  <div className={cn('font-medium mt-0.5', SEVERITY_CONFIG[selected.severity].text)}>
                    {SEVERITY_CONFIG[selected.severity].label}
                  </div>
                </div>
                <div>
                  <span className="text-text-muted">Confidence</span>
                  <div className="text-text-primary mt-0.5 capitalize">{selected.confidence}</div>
                </div>
                <div>
                  <span className="text-text-muted">Status</span>
                  <div className="text-text-primary mt-0.5 capitalize">{selected.verificationState.replace('-', ' ')}</div>
                </div>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-text-primary mb-1">Description</h3>
                <p className="text-xs text-text-secondary">{selected.description}</p>
              </div>
              {selected.evidence && (
                <div>
                  <h3 className="text-xs font-semibold text-text-primary mb-1">Evidence</h3>
                  <pre className="p-3 bg-surface-2 rounded-md font-mono text-2xs text-text-secondary overflow-x-auto">
                    {selected.evidence}
                  </pre>
                </div>
              )}
              {selected.remediation && (
                <div>
                  <h3 className="text-xs font-semibold text-text-primary mb-1">Remediation</h3>
                  <p className="text-xs text-text-secondary">{selected.remediation}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              Select a finding to view details
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
