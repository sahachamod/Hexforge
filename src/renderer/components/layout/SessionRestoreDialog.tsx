import React, { useState, useEffect } from 'react'
import { Database, RotateCcw, Trash2, Shield, Clock, Bug, FolderOpen } from 'lucide-react'

interface SessionStats {
  projects: number
  requests: number
  findings: number
  lastActivity: string | null
}

export function SessionRestoreDialog() {
  const [visible, setVisible] = useState(false)
  const [stats, setStats] = useState<SessionStats | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const cleanup = window.omega.on('session:previous-found', (data: unknown) => {
      const s = data as SessionStats
      setStats(s)
      setVisible(true)
    })
    return cleanup
  }, [])

  const handleResume = async () => {
    setLoading(true)
    await window.omega.sessionPersist.resumePrevious()
    setVisible(false)
    setLoading(false)
    window.location.reload()
  }

  const handleFresh = async () => {
    setLoading(true)
    await window.omega.sessionPersist.startFresh()
    setVisible(false)
    setLoading(false)
    window.location.reload()
  }

  if (!visible) return null

  const timeAgo = stats?.lastActivity ? formatTimeAgo(stats.lastActivity) : 'Unknown'

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-surface-1 border border-border rounded-2xl shadow-2xl w-[520px] overflow-hidden">
        {/* Header gradient */}
        <div className="h-1.5 bg-gradient-to-r from-cyan-500 via-violet-500 to-rose-500" />

        <div className="p-8">
          {/* Icon */}
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
              <Database size={28} className="text-violet-400" />
            </div>
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-text-primary text-center mb-2">
            Previous Session Found
          </h2>
          <p className="text-sm text-text-secondary text-center mb-6">
            HexForge found data from a previous session. Would you like to continue where you left off?
          </p>

          {/* Stats cards */}
          {stats && (
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-surface-2 rounded-lg p-3 flex items-center gap-3">
                <FolderOpen size={18} className="text-cyan-400" />
                <div>
                  <div className="text-xs text-text-muted">Projects</div>
                  <div className="text-sm font-semibold text-text-primary">{stats.projects}</div>
                </div>
              </div>
              <div className="bg-surface-2 rounded-lg p-3 flex items-center gap-3">
                <Shield size={18} className="text-green-400" />
                <div>
                  <div className="text-xs text-text-muted">Requests</div>
                  <div className="text-sm font-semibold text-text-primary">{stats.requests.toLocaleString()}</div>
                </div>
              </div>
              <div className="bg-surface-2 rounded-lg p-3 flex items-center gap-3">
                <Bug size={18} className="text-amber-400" />
                <div>
                  <div className="text-xs text-text-muted">Findings</div>
                  <div className="text-sm font-semibold text-text-primary">{stats.findings}</div>
                </div>
              </div>
              <div className="bg-surface-2 rounded-lg p-3 flex items-center gap-3">
                <Clock size={18} className="text-text-muted" />
                <div>
                  <div className="text-xs text-text-muted">Last Active</div>
                  <div className="text-sm font-semibold text-text-primary">{timeAgo}</div>
                </div>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-3">
            <button
              onClick={handleResume}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              <RotateCcw size={16} />
              Resume Session
            </button>
            <button
              onClick={handleFresh}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-surface-2 hover:bg-surface-3 text-text-primary border border-border rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              <Trash2 size={16} />
              Start Fresh
            </button>
          </div>

          {loading && (
            <p className="text-xs text-text-muted text-center mt-3 animate-pulse">
              {loading ? 'Preparing session...' : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function formatTimeAgo(isoString: string): string {
  try {
    const date = new Date(isoString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString()
  } catch {
    return 'Unknown'
  }
}
