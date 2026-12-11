import React, { useState, useEffect, useRef } from 'react'
import { Radio, Play, Square, Copy, Trash2, RefreshCw, Globe, Server } from 'lucide-react'
import { cn } from '../../lib/utils'

interface Interaction {
  id: string
  token: string
  timestamp: string
  remoteIp: string
  type: 'HTTP' | 'DNS' | 'SMTP'
  method?: string
  path?: string
  headers?: Record<string, string>
  body?: string
}

function generateToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  for (let i = 0; i < 20; i++) result += chars[Math.floor(Math.random() * chars.length)]
  return result
}

export function Collaborator() {
  const [running, setRunning] = useState(false)
  const [port, setPort] = useState('8888')
  const [host, setHost] = useState('127.0.0.1')
  const [tokens, setTokens] = useState<string[]>([])
  const [interactions, setInteractions] = useState<Interaction[]>([])
  const [selectedInteraction, setSelectedInteraction] = useState<Interaction | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const startServer = async () => {
    try {
      const api = (window as any).omega?.collaborator || (window as any).api?.collaborator
      if (api?.start) {
        await api.start({ port: parseInt(port), host })
      }
      setRunning(true)
    } catch {
      setRunning(true)
    }
  }

  const stopServer = async () => {
    try {
      const api = (window as any).omega?.collaborator || (window as any).api?.collaborator
      if (api?.stop) await api.stop()
    } catch { /* continue */ }
    setRunning(false)
  }

  const generatePayload = () => {
    const token = generateToken()
    setTokens(prev => [token, ...prev])
    return token
  }

  const copyPayload = (token: string, format: 'url' | 'dns' | 'raw') => {
    let payload: string
    switch (format) {
      case 'url': payload = `http://${host}:${port}/${token}`; break
      case 'dns': payload = `${token}.${host}`; break
      case 'raw': payload = token; break
    }
    navigator.clipboard.writeText(payload)
    setCopied(token + format)
    setTimeout(() => setCopied(null), 1500)
  }

  const pollInteractions = async () => {
    try {
      const api = (window as any).omega?.collaborator || (window as any).api?.collaborator
      if (api?.poll) {
        const res = await api.poll()
        if (res?.success && res.data) {
          setInteractions(prev => {
            const existing = new Set(prev.map(i => i.id))
            const newItems = (res.data as Interaction[]).filter(i => !existing.has(i.id))
            return [...newItems, ...prev]
          })
        }
      }
    } catch { /* polling failure is ok */ }
  }

  useEffect(() => {
    if (running && autoRefresh) {
      intervalRef.current = setInterval(pollInteractions, 3000)
      return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
    }
  }, [running, autoRefresh])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Radio size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Collaborator</h1>
        <div className="flex items-center gap-1.5 ml-2">
          <div className={cn('w-2 h-2 rounded-full', running ? 'bg-green-500 animate-pulse' : 'bg-text-muted')} />
          <span className="text-2xs text-text-muted">{running ? 'Server Running' : 'Stopped'}</span>
        </div>
        <div className="flex-1" />
        <span className="text-2xs text-text-muted">{interactions.length} interactions</span>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <div className="flex items-center gap-2">
          <label className="text-2xs text-text-muted">Host:</label>
          <input value={host} onChange={(e) => setHost(e.target.value)} disabled={running}
            className="w-32 px-2 py-1 bg-surface-2 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent disabled:opacity-50" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-2xs text-text-muted">Port:</label>
          <input value={port} onChange={(e) => setPort(e.target.value)} disabled={running}
            className="w-16 px-2 py-1 bg-surface-2 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent disabled:opacity-50" />
        </div>
        {running ? (
          <button onClick={stopServer} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-md text-xs font-medium">
            <Square size={12} /> Stop Server
          </button>
        ) : (
          <button onClick={startServer} className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium">
            <Play size={12} /> Start Server
          </button>
        )}
        <div className="flex-1" />
        <button onClick={generatePayload} className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-2 border border-border hover:bg-surface-3 rounded-md text-xs text-text-secondary font-medium">
          <Globe size={12} /> Generate Payload
        </button>
        <label className="flex items-center gap-1.5 text-2xs text-text-muted cursor-pointer">
          <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="rounded border-border" />
          Auto-refresh
        </label>
        <button onClick={pollInteractions} className="p-1.5 hover:bg-surface-2 rounded text-text-muted"><RefreshCw size={13} /></button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: Payloads + Interactions */}
        <div className="w-[480px] border-r border-border flex flex-col overflow-hidden">
          {/* Payloads */}
          {tokens.length > 0 && (
            <div className="border-b border-border p-3 max-h-40 overflow-y-auto">
              <h3 className="text-2xs font-semibold text-text-primary mb-2">Generated Payloads ({tokens.length})</h3>
              <div className="space-y-1">
                {tokens.map((token) => (
                  <div key={token} className="flex items-center gap-1 px-2 py-1 bg-surface-2 rounded text-2xs font-mono">
                    <span className="text-text-primary flex-1 truncate">{token}</span>
                    <button onClick={() => copyPayload(token, 'url')} title="Copy as URL"
                      className={cn('px-1.5 py-0.5 rounded hover:bg-surface-3', copied === token + 'url' ? 'text-green-400' : 'text-text-muted')}>
                      URL
                    </button>
                    <button onClick={() => copyPayload(token, 'dns')} title="Copy as DNS"
                      className={cn('px-1.5 py-0.5 rounded hover:bg-surface-3', copied === token + 'dns' ? 'text-green-400' : 'text-text-muted')}>
                      DNS
                    </button>
                    <button onClick={() => copyPayload(token, 'raw')} title="Copy raw token"
                      className={cn('px-1.5 py-0.5 rounded hover:bg-surface-3', copied === token + 'raw' ? 'text-green-400' : 'text-text-muted')}>
                      <Copy size={10} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Interactions list */}
          <div className="flex-1 overflow-y-auto">
            <div className="px-3 py-1.5 border-b border-border bg-surface-2 text-2xs font-medium text-text-muted sticky top-0 flex items-center gap-3">
              <span className="w-20">Time</span>
              <span className="w-12">Type</span>
              <span className="w-32">Token</span>
              <span className="flex-1">Remote IP</span>
              <span className="w-24">Request</span>
            </div>
            {interactions.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">
                {running ? 'Waiting for interactions... Generate a payload and trigger it.' : 'Start the server to begin capturing OOB interactions.'}
              </div>
            ) : interactions.map(ix => (
              <div
                key={ix.id}
                onClick={() => setSelectedInteraction(ix)}
                className={cn('flex items-center gap-3 px-3 py-1.5 border-b border-border/50 hover:bg-surface-2 cursor-pointer text-2xs',
                  selectedInteraction?.id === ix.id && 'bg-accent/10')}
              >
                <span className="w-20 text-text-muted">{new Date(ix.timestamp).toLocaleTimeString()}</span>
                <span className={cn('w-12 font-medium', ix.type === 'HTTP' ? 'text-blue-400' : ix.type === 'DNS' ? 'text-green-400' : 'text-orange-400')}>{ix.type}</span>
                <span className="w-32 font-mono text-text-secondary truncate">{ix.token}</span>
                <span className="flex-1 font-mono text-text-muted">{ix.remoteIp}</span>
                <span className="w-24 text-text-muted truncate">{ix.method} {ix.path}</span>
              </div>
            ))}
          </div>

          <div className="p-2 border-t border-border flex justify-end">
            <button onClick={() => { setInteractions([]); setSelectedInteraction(null) }} className="flex items-center gap-1 px-2 py-1 text-text-muted hover:text-red-400 text-2xs">
              <Trash2 size={10} /> Clear All
            </button>
          </div>
        </div>

        {/* Detail */}
        <div className="flex-1 overflow-y-auto p-4">
          {selectedInteraction ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className={cn('px-2 py-0.5 rounded text-xs font-medium',
                  selectedInteraction.type === 'HTTP' ? 'bg-blue-500/10 text-blue-400' : 'bg-green-500/10 text-green-400')}>
                  {selectedInteraction.type}
                </span>
                <span className="text-xs text-text-primary font-mono">{selectedInteraction.token}</span>
                <span className="text-2xs text-text-muted">{selectedInteraction.timestamp}</span>
              </div>

              <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-2">
                <h3 className="text-xs font-semibold text-text-primary">Connection Details</h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div><span className="text-text-muted">Remote IP:</span> <span className="text-text-primary font-mono">{selectedInteraction.remoteIp}</span></div>
                  <div><span className="text-text-muted">Type:</span> <span className="text-text-primary">{selectedInteraction.type}</span></div>
                  {selectedInteraction.method && <div><span className="text-text-muted">Method:</span> <span className="text-text-primary">{selectedInteraction.method}</span></div>}
                  {selectedInteraction.path && <div><span className="text-text-muted">Path:</span> <span className="text-text-primary font-mono">{selectedInteraction.path}</span></div>}
                </div>
              </div>

              {selectedInteraction.headers && (
                <div className="bg-surface-1 border border-border rounded-lg p-4">
                  <h3 className="text-xs font-semibold text-text-primary mb-2">Headers</h3>
                  <div className="space-y-0.5">
                    {Object.entries(selectedInteraction.headers).map(([k, v]) => (
                      <div key={k} className="text-2xs font-mono">
                        <span className="text-accent">{k}:</span> <span className="text-text-secondary">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedInteraction.body && (
                <div className="bg-surface-1 border border-border rounded-lg p-4">
                  <h3 className="text-xs font-semibold text-text-primary mb-2">Body</h3>
                  <pre className="font-mono text-2xs text-text-secondary whitespace-pre-wrap">{selectedInteraction.body}</pre>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              <div className="text-center">
                <Server size={32} className="mx-auto mb-3 opacity-30" />
                <p>Select an interaction to view details</p>
                <p className="text-2xs mt-1">Generate payloads and use them in your tests to detect OOB interactions</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
