import React, { useState, useEffect, useCallback } from 'react'
import {
  Shield, Activity, AlertTriangle, Scan, Target,
  Plus, ArrowRight, Repeat2, Binary, Zap,
  Circle, ExternalLink, ChevronRight, FolderOpen, Clock,
  CheckCircle2, Info
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore, type NavSection } from '../../stores/app-store'
import type { HttpTransaction } from '../../../shared/types/models'

function methodColor(method: string): string {
  const colors: Record<string, string> = {
    GET: 'text-green-400', POST: 'text-blue-400', PUT: 'text-orange-400',
    DELETE: 'text-red-400', PATCH: 'text-purple-400', HEAD: 'text-cyan-400',
    OPTIONS: 'text-yellow-400'
  }
  return colors[method] || 'text-text-secondary'
}

function statusColor(code: number | null): string {
  if (!code) return 'text-text-muted'
  if (code < 300) return 'text-green-400'
  if (code < 400) return 'text-blue-400'
  if (code < 500) return 'text-orange-400'
  return 'text-red-400'
}

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime()
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return new Date(ts).toLocaleDateString()
}

export function Dashboard() {
  const { activeProject, proxyStatus, setCurrentView, setActiveProject, setProjects } = useAppStore()
  const [showNewProject, setShowNewProject] = useState(!activeProject)
  const [projectName, setProjectName] = useState('')
  const [projectDesc, setProjectDesc] = useState('')
  const [recentRequests, setRecentRequests] = useState<HttpTransaction[]>([])
  const [findingsCount, setFindingsCount] = useState(0)
  const [requestCount, setRequestCount] = useState(0)

  const loadStats = useCallback(async () => {
    try {
      const histResult = await window.omega.history.list({ limit: 10, sort: 'timestamp', order: 'desc' })
      if (histResult.success && histResult.data) {
        const hd = histResult.data as any
        const histItems = Array.isArray(hd) ? hd : (hd.items || hd.transactions || [])
        setRecentRequests(histItems as HttpTransaction[])
        setRequestCount(hd.total || histItems.length || 0)
      }
    } catch {}
    try {
      const findResult = await window.omega.findings.list()
      if (findResult.success && findResult.data) {
        const fd = findResult.data as any
        const findItems = fd.findings || (Array.isArray(fd) ? fd : [])
        setFindingsCount(fd.total || findItems.length || 0)
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (activeProject) {
      loadStats()
      const interval = setInterval(loadStats, 5000)
      return () => clearInterval(interval)
    }
  }, [activeProject, loadStats])

  useEffect(() => {
    const unsub = window.omega.on('event:proxy-request', () => {
      setRequestCount(c => c + 1)
    })
    return unsub
  }, [])

  const handleCreateProject = async () => {
    if (!projectName.trim()) return
    const result = await window.omega.projects.create(projectName.trim(), projectDesc.trim())
    if (result.success && result.data) {
      setActiveProject(result.data)
      const listResult = await window.omega.projects.list()
      if (listResult.success && listResult.data) setProjects(listResult.data)
      setShowNewProject(false)
      setProjectName('')
      setProjectDesc('')
    }
  }

  if (showNewProject && !activeProject) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 via-purple-600 to-rose-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-purple-500/20">
              <svg viewBox="0 0 28 28" fill="none" className="w-9 h-9">
                <polygon points="14,2 25,8 25,20 14,26 3,20 3,8" fill="none" stroke="white" strokeWidth="1.5" opacity="0.9"/>
                <rect x="8" y="9" width="2.5" height="10" rx="0.5" fill="white"/>
                <rect x="17.5" y="9" width="2.5" height="10" rx="0.5" fill="white"/>
                <rect x="8" y="13" width="12" height="2.5" rx="0.5" fill="white"/>
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-text-primary mb-2">Welcome to HexForge</h1>
            <p className="text-sm text-text-secondary">Web Application Security Testing Suite</p>
          </div>
          <div className="bg-surface-1 border border-border rounded-lg p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">Project Name</label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="My Security Assessment"
                className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">Description</label>
              <textarea
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                placeholder="Brief description..."
                rows={2}
                className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent resize-none"
              />
            </div>
            <button
              onClick={handleCreateProject}
              disabled={!projectName.trim()}
              className="w-full py-2.5 px-4 bg-accent hover:bg-accent-hover text-white rounded-md text-sm font-medium transition-colors disabled:opacity-40"
            >
              Create Project
            </button>
          </div>
        </div>
      </div>
    )
  }

  const stats = [
    {
      label: 'Requests',
      value: requestCount || proxyStatus.totalRequests,
      icon: Activity,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/20'
    },
    {
      label: 'Findings',
      value: findingsCount,
      icon: AlertTriangle,
      color: 'text-orange-400',
      bg: 'bg-orange-500/10',
      border: 'border-orange-500/20'
    },
    {
      label: 'Proxy',
      value: proxyStatus.running ? 'Active' : 'Stopped',
      icon: Shield,
      color: proxyStatus.running ? 'text-green-400' : 'text-text-muted',
      bg: proxyStatus.running ? 'bg-green-500/10' : 'bg-surface-2',
      border: proxyStatus.running ? 'border-green-500/20' : 'border-border'
    },
    {
      label: 'Scanner',
      value: 'Idle',
      icon: Scan,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10',
      border: 'border-purple-500/20'
    }
  ]

  const quickActions: { label: string; desc: string; view: NavSection; icon: React.ElementType; accent: string }[] = [
    { label: 'Proxy', desc: 'Intercept HTTP traffic', view: 'proxy-intercept', icon: Shield, accent: 'group-hover:text-green-400' },
    { label: 'Repeater', desc: 'Craft & send requests', view: 'repeater', icon: Repeat2, accent: 'group-hover:text-blue-400' },
    { label: 'Intruder', desc: 'Automated attacks', view: 'intruder', icon: Zap, accent: 'group-hover:text-orange-400' },
    { label: 'Scanner', desc: 'Find vulnerabilities', view: 'scanner', icon: Scan, accent: 'group-hover:text-purple-400' },
    { label: 'Decoder', desc: 'Encode & decode data', view: 'decoder', icon: Binary, accent: 'group-hover:text-cyan-400' },
    { label: 'Findings', desc: 'View vulnerabilities', view: 'findings', icon: AlertTriangle, accent: 'group-hover:text-red-400' }
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Page Title */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-text-primary">Dashboard</h1>
            {activeProject && (
              <div className="flex items-center gap-2 mt-1">
                <FolderOpen size={12} className="text-text-muted" />
                <span className="text-xs text-text-secondary">{activeProject.name}</span>
                {activeProject.createdAt && (
                  <span className="text-2xs text-text-muted">· Created {new Date(activeProject.createdAt).toLocaleDateString()}</span>
                )}
              </div>
            )}
          </div>
          <button
            onClick={() => setShowNewProject(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-text-secondary hover:text-accent bg-surface-1 border border-border rounded-md hover:border-accent/30 transition-colors"
          >
            <Plus size={12} /> New Project
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-4 gap-3">
          {stats.map((stat) => (
            <div key={stat.label} className={cn('border rounded-lg p-4', stat.bg, stat.border)}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">{stat.label}</span>
                <stat.icon size={14} className={stat.color} />
              </div>
              <div className={cn('text-xl font-bold', stat.color)}>{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Quick Actions</h2>
          <div className="grid grid-cols-6 gap-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => setCurrentView(action.view)}
                className="group flex flex-col items-center gap-2 p-4 bg-surface-1 border border-border rounded-lg hover:bg-surface-2 hover:border-accent/30 transition-all text-center"
              >
                <action.icon size={20} className={cn('text-text-muted transition-colors', action.accent)} />
                <div>
                  <div className="text-xs font-medium text-text-primary">{action.label}</div>
                  <div className="text-2xs text-text-muted mt-0.5">{action.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-5 gap-4">
          {/* Recent Traffic — wider */}
          <div className="col-span-3 bg-surface-1 border border-border rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
              <h2 className="text-xs font-semibold text-text-primary">Recent Traffic</h2>
              <button
                onClick={() => setCurrentView('proxy-history')}
                className="text-2xs text-accent hover:text-accent-hover flex items-center gap-1 transition-colors"
              >
                View All <ChevronRight size={10} />
              </button>
            </div>
            {recentRequests.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-text-muted">
                <Activity size={24} className="mb-2 opacity-40" />
                <span className="text-xs">No traffic captured yet</span>
                <span className="text-2xs mt-1">Start the proxy and browse a target</span>
              </div>
            ) : (
              <div className="divide-y divide-border-muted">
                {recentRequests.slice(0, 8).map((tx, i) => (
                  <div
                    key={tx.id || i}
                    className="flex items-center gap-3 px-4 py-1.5 hover:bg-surface-2 cursor-pointer transition-colors text-xs"
                    onClick={() => setCurrentView('proxy-history')}
                  >
                    <span className={cn('w-12 font-mono font-bold text-2xs', methodColor(tx.method))}>{tx.method}</span>
                    <span className={cn('w-10 font-mono font-bold text-2xs', statusColor(tx.responseStatusCode))}>{tx.responseStatusCode || '—'}</span>
                    <span className="flex-1 font-mono text-text-secondary truncate text-2xs">{tx.host}{tx.path}</span>
                    <span className="text-2xs text-text-muted w-14 text-right">{tx.duration ? `${tx.duration}ms` : '—'}</span>
                    <span className="text-2xs text-text-muted w-16 text-right">{timeAgo(tx.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="col-span-2 space-y-4">
            {/* Proxy Status Card */}
            <div className="bg-surface-1 border border-border rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-text-primary">Proxy Status</h2>
                <div className="flex items-center gap-1.5">
                  <Circle
                    size={6}
                    className={cn('fill-current', proxyStatus.running ? 'text-green-500 animate-status-pulse' : 'text-text-muted')}
                  />
                  <span className={cn('text-2xs font-medium', proxyStatus.running ? 'text-green-400' : 'text-text-muted')}>
                    {proxyStatus.running ? 'Running' : 'Stopped'}
                  </span>
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-text-muted">Listener</span>
                  <span className="font-mono text-text-primary">{proxyStatus.address}:{proxyStatus.port}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Intercept</span>
                  <span className={cn('font-medium', proxyStatus.interceptEnabled ? 'text-orange-400' : 'text-text-muted')}>
                    {proxyStatus.interceptEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Requests</span>
                  <span className="font-mono text-text-primary">{requestCount || proxyStatus.totalRequests}</span>
                </div>
              </div>
              <button
                onClick={() => setCurrentView('proxy-intercept')}
                className="w-full mt-3 py-1.5 text-2xs font-medium text-accent hover:text-accent-hover bg-accent-muted rounded-md transition-colors"
              >
                {proxyStatus.running ? 'Open Proxy' : 'Start Proxy'}
              </button>
            </div>

            {/* Getting Started */}
            <div className="bg-surface-1 border border-border rounded-lg p-4">
              <h2 className="text-xs font-semibold text-text-primary mb-3">Getting Started</h2>
              <div className="space-y-2">
                {[
                  { step: '1', text: 'Start the proxy listener', done: proxyStatus.running },
                  { step: '2', text: 'Install HexForge CA certificate', done: false },
                  { step: '3', text: 'Configure browser proxy settings', done: false },
                  { step: '4', text: 'Browse target application', done: (requestCount || proxyStatus.totalRequests) > 0 },
                  { step: '5', text: 'Analyze traffic & test', done: false }
                ].map(item => (
                  <div key={item.step} className="flex items-center gap-2.5 text-xs">
                    {item.done ? (
                      <CheckCircle2 size={14} className="text-green-400 flex-shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-text-muted flex items-center justify-center flex-shrink-0">
                        <span className="text-2xs text-text-muted">{item.step}</span>
                      </div>
                    )}
                    <span className={cn(item.done ? 'text-text-muted line-through' : 'text-text-secondary')}>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
