import React, { useState, useRef, useEffect } from 'react'
import { Plug, Send, X, Trash2, ArrowDown, Circle, ArrowUpRight, ArrowDownLeft, Info, Activity } from 'lucide-react'
import { cn } from '../../lib/utils'

interface WsMessage {
  id: string
  direction: 'sent' | 'received' | 'system'
  data: string
  type: 'text' | 'binary' | 'ping' | 'pong' | 'info'
  timestamp: string
  size: number
}

function toHexPreview(data: string, maxBytes: number = 128): string {
  const bytes = new TextEncoder().encode(data).slice(0, maxBytes)
  const lines: string[] = []
  for (let i = 0; i < bytes.length; i += 16) {
    const chunk = bytes.slice(i, i + 16)
    const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(chunk).map(b => (b >= 32 && b < 127) ? String.fromCharCode(b) : '.').join('')
    lines.push(`${i.toString(16).padStart(4, '0')}  ${hex.padEnd(47)}  ${ascii}`)
  }
  return lines.join('\n')
}

export function WebSocketTester() {
  const [url, setUrl] = useState('wss://')
  const [protocols, setProtocols] = useState('')
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<WsMessage[]>([])
  const [autoScroll, setAutoScroll] = useState(true)
  const [showHex, setShowHex] = useState(false)
  const [pingCount, setPingCount] = useState(0)
  const [selectedMsg, setSelectedMsg] = useState<WsMessage | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const startTime = useRef<number>(0)

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, autoScroll])

  useEffect(() => {
    return () => { wsRef.current?.close() }
  }, [])

  const addMsg = (msg: Omit<WsMessage, 'id' | 'timestamp' | 'size'> & { data: string }) => {
    setMessages(prev => [...prev, {
      ...msg,
      id: String(Date.now()) + Math.random(),
      timestamp: new Date().toISOString(),
      size: new TextEncoder().encode(msg.data).length,
    }])
  }

  const connect = () => {
    if (!url) return
    setConnecting(true)
    try {
      const protos = protocols ? protocols.split(',').map(p => p.trim()).filter(Boolean) : undefined
      const ws = new WebSocket(url, protos)
      wsRef.current = ws
      startTime.current = Date.now()

      ws.binaryType = 'arraybuffer'

      ws.onopen = () => {
        setConnected(true)
        setConnecting(false)
        addMsg({ direction: 'system', data: `Connected to ${url}${ws.protocol ? ` (protocol: ${ws.protocol})` : ''}`, type: 'info' })
      }

      ws.onmessage = (e) => {
        if (e.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(e.data)
          const hex = Array.from(bytes.slice(0, 200)).map(b => b.toString(16).padStart(2, '0')).join(' ')
          addMsg({ direction: 'received', data: hex, type: 'binary' })
        } else {
          addMsg({ direction: 'received', data: e.data, type: 'text' })
        }
      }

      ws.onerror = () => {
        addMsg({ direction: 'system', data: 'Connection error', type: 'info' })
        setConnected(false)
        setConnecting(false)
      }

      ws.onclose = (e) => {
        addMsg({ direction: 'system', data: `Disconnected (code: ${e.code}, reason: ${e.reason || 'none'})`, type: 'info' })
        setConnected(false)
        setConnecting(false)
      }
    } catch {
      setConnecting(false)
    }
  }

  const disconnect = () => {
    wsRef.current?.close()
    wsRef.current = null
    setConnected(false)
  }

  const sendMessage = () => {
    if (!message || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    wsRef.current.send(message)
    addMsg({ direction: 'sent', data: message, type: 'text' })
    setMessage('')
  }

  const sendPing = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    wsRef.current.send('ping')
    setPingCount(c => c + 1)
    addMsg({ direction: 'sent', data: 'PING', type: 'ping' })
  }

  const sentCount = messages.filter(m => m.direction === 'sent').length
  const recvCount = messages.filter(m => m.direction === 'received').length
  const totalBytes = messages.reduce((acc, m) => acc + m.size, 0)

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Plug size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">WebSocket Tester</h1>
        <div className="flex items-center gap-1.5 ml-2">
          <Circle size={8} className={cn('fill-current', connected ? 'text-green-500' : connecting ? 'text-yellow-500 animate-pulse' : 'text-text-muted')} />
          <span className="text-2xs text-text-muted">{connected ? 'Connected' : connecting ? 'Connecting...' : 'Disconnected'}</span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-3 text-2xs text-text-muted">
          <span><ArrowUpRight size={10} className="inline text-blue-400" /> {sentCount}</span>
          <span><ArrowDownLeft size={10} className="inline text-green-400" /> {recvCount}</span>
          <span>{(totalBytes / 1024).toFixed(1)} KB</span>
        </div>
      </div>

      {/* Connection bar */}
      <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="wss://echo.websocket.org"
          className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          onKeyDown={(e) => e.key === 'Enter' && !connected && connect()} disabled={connected} />
        <input type="text" value={protocols} onChange={(e) => setProtocols(e.target.value)} placeholder="Protocols (optional)"
          className="w-40 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          disabled={connected} />
        {connected ? (
          <button onClick={disconnect} className="flex items-center gap-1.5 px-4 py-1.5 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-md text-xs font-medium transition-colors">
            <X size={12} /> Disconnect
          </button>
        ) : (
          <button onClick={connect} disabled={!url || connecting}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
            <Plug size={12} /> Connect
          </button>
        )}
      </div>

      {/* Connection info */}
      {connected && wsRef.current && (
        <div className="flex items-center gap-4 px-3 py-1 border-b border-border bg-surface-2 text-2xs text-text-muted">
          <span><Info size={10} className="inline mr-1" />URL: <span className="font-mono text-text-secondary">{url}</span></span>
          {wsRef.current.protocol && <span>Protocol: <span className="text-text-secondary">{wsRef.current.protocol}</span></span>}
          {wsRef.current.extensions && <span>Extensions: <span className="text-text-secondary">{wsRef.current.extensions || 'none'}</span></span>}
          <span>Uptime: <span className="text-text-secondary">{Math.round((Date.now() - startTime.current) / 1000)}s</span></span>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        {/* Messages */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-1">
            {messages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">
                {connected ? 'Waiting for messages...' : 'Connect to a WebSocket server to begin testing'}
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} onClick={() => setSelectedMsg(msg)}
                  className={cn('flex gap-2 px-3 py-1.5 rounded-md text-xs cursor-pointer transition-colors',
                    msg.direction === 'sent' ? 'bg-blue-500/10 ml-12 hover:bg-blue-500/15' :
                    msg.direction === 'received' ? 'bg-surface-1 mr-12 hover:bg-surface-2' :
                    'bg-surface-2 mx-6 italic',
                    selectedMsg?.id === msg.id && 'ring-1 ring-accent')}>
                  <div className="flex-shrink-0 mt-0.5">
                    {msg.direction === 'sent' ? <ArrowUpRight size={12} className="text-blue-400" /> :
                     msg.direction === 'received' ? <ArrowDownLeft size={12} className="text-green-400" /> :
                     <Activity size={12} className="text-text-muted" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={cn('text-2xs font-medium',
                        msg.direction === 'sent' ? 'text-blue-400' : msg.direction === 'received' ? 'text-green-400' : 'text-text-muted')}>
                        {msg.direction === 'sent' ? 'SENT' : msg.direction === 'received' ? 'RECEIVED' : 'SYSTEM'}
                      </span>
                      <span className="text-2xs text-text-muted">{new Date(msg.timestamp).toLocaleTimeString()}</span>
                      <span className={cn('px-1 py-0 rounded text-2xs',
                        msg.type === 'text' ? 'bg-green-500/10 text-green-400' :
                        msg.type === 'binary' ? 'bg-orange-500/10 text-orange-400' :
                        msg.type === 'ping' || msg.type === 'pong' ? 'bg-purple-500/10 text-purple-400' :
                        'bg-surface-3 text-text-muted')}>{msg.type}</span>
                      <span className="text-2xs text-text-muted ml-auto">{msg.size}B</span>
                    </div>
                    <pre className="font-mono text-text-primary whitespace-pre-wrap break-all">
                      {showHex && msg.type !== 'info' ? toHexPreview(msg.data) : msg.data}
                    </pre>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Send bar */}
          <div className="flex items-center gap-2 p-3 border-t border-border bg-surface-1">
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type a message..."
              className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent resize-none"
              rows={1} disabled={!connected}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }}} />
            <button onClick={sendMessage} disabled={!connected || !message}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
              <Send size={12} /> Send
            </button>
            <button onClick={sendPing} disabled={!connected}
              className="px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-secondary hover:bg-surface-3 disabled:opacity-40">
              Ping
            </button>
            <button onClick={() => setShowHex(!showHex)}
              className={cn('p-1.5 rounded', showHex ? 'bg-accent/20 text-accent' : 'text-text-muted hover:bg-surface-2')} title="Toggle hex view">
              Hex
            </button>
            <button onClick={() => setAutoScroll(!autoScroll)}
              className={cn('p-1.5 rounded', autoScroll ? 'bg-accent/20 text-accent' : 'text-text-muted hover:bg-surface-2')}>
              <ArrowDown size={14} />
            </button>
            <button onClick={() => { setMessages([]); setSelectedMsg(null) }} className="p-1.5 rounded hover:bg-surface-2 text-text-muted"><Trash2 size={14} /></button>
          </div>
        </div>

        {/* Detail panel */}
        {selectedMsg && selectedMsg.direction !== 'system' && (
          <div className="w-80 border-l border-border overflow-y-auto p-3 bg-surface-1">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Frame Details</h3>
              <button onClick={() => setSelectedMsg(null)} className="text-text-muted hover:text-text-secondary"><X size={12} /></button>
            </div>
            <div className="space-y-2 text-2xs">
              <div><span className="text-text-muted">Direction:</span> <span className="text-text-primary capitalize">{selectedMsg.direction}</span></div>
              <div><span className="text-text-muted">Type:</span> <span className="text-text-primary">{selectedMsg.type}</span></div>
              <div><span className="text-text-muted">Size:</span> <span className="text-text-primary">{selectedMsg.size} bytes</span></div>
              <div><span className="text-text-muted">Time:</span> <span className="text-text-primary">{new Date(selectedMsg.timestamp).toISOString()}</span></div>
            </div>
            <div className="mt-3">
              <span className="text-2xs text-text-muted">Payload</span>
              <pre className="mt-1 p-2 bg-surface-2 rounded font-mono text-2xs text-text-secondary whitespace-pre-wrap break-all max-h-48 overflow-y-auto">{selectedMsg.data}</pre>
            </div>
            <div className="mt-3">
              <span className="text-2xs text-text-muted">Hex Dump</span>
              <pre className="mt-1 p-2 bg-surface-2 rounded font-mono text-2xs text-text-secondary whitespace-pre max-h-48 overflow-y-auto">{toHexPreview(selectedMsg.data)}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
