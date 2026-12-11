import React, { useState, useEffect } from 'react'
import { Circle, Shield, Activity, Database, Clock, Eye } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

export function StatusBar() {
  const { proxyStatus, activeProject } = useAppStore()
  const [liveCount, setLiveCount] = useState(0)
  const [time, setTime] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const unsub = window.omega.on('event:proxy-request', () => {
      setLiveCount(c => c + 1)
    })
    return unsub
  }, [])

  const totalRequests = liveCount + proxyStatus.totalRequests

  return (
    <div className="h-6 bg-surface-1 border-t border-border flex items-center px-3 text-2xs text-text-muted gap-3 select-none flex-shrink-0">
      {/* Proxy indicator */}
      <div className="flex items-center gap-1.5">
        <Circle
          size={6}
          className={cn(
            'fill-current',
            proxyStatus.running ? 'text-green-500 animate-status-pulse' : 'text-red-400'
          )}
        />
        <Shield size={10} />
        <span className={cn(proxyStatus.running ? 'text-text-secondary' : 'text-text-muted')}>
          {proxyStatus.running ? `${proxyStatus.address}:${proxyStatus.port}` : 'Proxy Off'}
        </span>
      </div>

      <div className="w-px h-3 bg-border" />

      {/* Intercept */}
      {proxyStatus.interceptEnabled && (
        <>
          <div className="flex items-center gap-1">
            <Eye size={10} className="text-orange-400" />
            <span className="text-orange-400 font-medium">INTERCEPT</span>
          </div>
          <div className="w-px h-3 bg-border" />
        </>
      )}

      {/* Traffic counter */}
      <div className="flex items-center gap-1.5">
        <Activity size={10} />
        <span>{totalRequests} req</span>
      </div>

      <div className="flex-1" />

      {/* Project */}
      {activeProject && (
        <>
          <div className="flex items-center gap-1.5">
            <Database size={10} />
            <span className="text-text-secondary">{activeProject.name}</span>
          </div>
          <div className="w-px h-3 bg-border" />
        </>
      )}

      {/* Clock */}
      <div className="flex items-center gap-1.5 tabular-nums">
        <Clock size={10} />
        <span>{time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
      </div>
    </div>
  )
}
