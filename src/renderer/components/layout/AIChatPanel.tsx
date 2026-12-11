import React, { useState, useCallback, useEffect, useRef } from 'react'
import {
  Bot, User, Send, X, Loader2, Copy, Check, Trash2,
  Terminal, Zap, AlertTriangle, Sparkles, Code2, Globe,
  Search, Shield, Crosshair, Radar, StopCircle
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isStreaming?: boolean
}

interface CLIStatus {
  available: boolean
  path: string | null
  version: string | null
}

type ScanType = 'full' | 'quick' | 'recon' | 'vuln'

const SYSTEM_PROMPT = `You are HexForge AI — the built-in penetration testing assistant for HexForge, a professional web application security testing suite. You are an expert in OWASP Top 10, web app security testing, API security, authentication attacks, business logic vulns, client-side and server-side attacks, WAF bypass, and payload crafting. Format responses with markdown. Use code blocks for payloads and technical details. Be thorough but concise.`

const SCAN_TYPES: { key: ScanType; label: string; icon: React.ElementType; desc: string }[] = [
  { key: 'full', label: 'Full Scan', icon: Shield, desc: 'Recon + ports + dirs + vulns' },
  { key: 'quick', label: 'Quick Scan', icon: Zap, desc: 'Headers + tech + WAF' },
  { key: 'recon', label: 'Recon', icon: Radar, desc: 'Fingerprint + nmap + dirs' },
  { key: 'vuln', label: 'Vuln Scan', icon: Crosshair, desc: 'Nikto + CVE detection' },
]

const QUICK_ACTIONS = [
  { key: 'xss', label: 'XSS', icon: Code2 },
  { key: 'sqli', label: 'SQLi', icon: Terminal },
  { key: 'ssrf', label: 'SSRF', icon: Globe },
]

function formatContent(content: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  let key = 0
  const codeBlockRegex = /```(\w*)\n?([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={key++} className="whitespace-pre-wrap">{content.slice(lastIndex, match.index)}</span>)
    }
    parts.push(<CodeBlock key={key++} lang={match[1]} code={match[2].trim()} />)
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < content.length) {
    parts.push(<span key={key++} className="whitespace-pre-wrap">{content.slice(lastIndex)}</span>)
  }
  return parts
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="my-1.5 rounded-md overflow-hidden border border-border">
      <div className="flex items-center justify-between px-2 py-1 bg-surface-2 text-2xs text-text-muted">
        <span>{lang || 'code'}</span>
        <button
          onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
          className="hover:text-text-secondary"
        >
          {copied ? <Check size={10} /> : <Copy size={10} />}
        </button>
      </div>
      <pre className="p-2 text-2xs font-mono bg-surface-0 overflow-x-auto text-text-secondary leading-4">{code}</pre>
    </div>
  )
}

export function AIChatPanel() {
  const { aiPanelOpen, toggleAIPanel } = useAppStore()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [scanUrl, setScanUrl] = useState('')
  const [scanType, setScanType] = useState<ScanType>('full')
  const [loading, setLoading] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [cliStatus, setCLIStatus] = useState<CLIStatus | null>(null)
  const [cliChecked, setCLIChecked] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [mode, setMode] = useState<'chat' | 'scan'>('scan')
  const [streamContent, setStreamContent] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const quickRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (aiPanelOpen && !cliChecked) {
      (window.omega as any).ai.status().then((res: any) => {
        if (res.success && res.data) setCLIStatus(res.data)
        setCLIChecked(true)
      }).catch(() => setCLIChecked(true))
    }
  }, [aiPanelOpen, cliChecked])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, loading, scanning, streamContent])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) setQuickOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Listen for streaming events
  useEffect(() => {
    if (!aiPanelOpen) return
    const unsub = (window.omega as any).on('event:ai-stream', (data: any) => {
      if (data.done) {
        setStreamContent('')
        if (data.fullText) {
          setMessages(prev => {
            const filtered = prev.filter(m => !m.isStreaming)
            return [...filtered, {
              id: `m-${Date.now()}-a`, role: 'assistant' as const,
              content: data.fullText, timestamp: Date.now()
            }]
          })
        }
        setScanning(false)
        setLoading(false)
      } else if (data.token) {
        setStreamContent(prev => prev + data.token)
      }
    })
    return unsub
  }, [aiPanelOpen])

  const sendMessage = useCallback(async (content: string) => {
    if (!content.trim() || loading || scanning || !cliStatus?.available) return

    const userMsg: ChatMessage = { id: `m-${Date.now()}-u`, role: 'user', content: content.trim(), timestamp: Date.now() }
    const updated = [...messages, userMsg]
    setMessages(updated)
    setInput('')
    setLoading(true)

    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    try {
      const apiMessages = updated.filter(m => !m.isStreaming).map(m => ({ role: m.role, content: m.content }))
      const result = await (window.omega as any).ai.chat({ messages: apiMessages, systemPrompt: SYSTEM_PROMPT })

      if (result.success && result.data) {
        setMessages([...updated, {
          id: `m-${Date.now()}-a`, role: 'assistant',
          content: result.data.content, timestamp: Date.now()
        }])
      } else {
        setMessages([...updated, {
          id: `m-${Date.now()}-e`, role: 'assistant',
          content: `**Error:** ${result.error || 'Failed to get response'}`, timestamp: Date.now()
        }])
      }
    } catch (err) {
      setMessages([...updated, {
        id: `m-${Date.now()}-e`, role: 'assistant',
        content: `**Error:** ${String(err)}`, timestamp: Date.now()
      }])
    } finally {
      setLoading(false)
    }
  }, [loading, scanning, cliStatus, messages])

  const startScan = useCallback(async () => {
    if (!scanUrl.trim() || scanning || !cliStatus?.available) return

    let url = scanUrl.trim()
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url
    }

    const scanLabel = SCAN_TYPES.find(s => s.key === scanType)?.label || 'Full Scan'
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`, role: 'user',
      content: `🎯 **${scanLabel}** on \`${url}\``, timestamp: Date.now()
    }
    setMessages(prev => [...prev, userMsg])
    setScanning(true)
    setStreamContent('')

    try {
      // This triggers streaming via event:ai-stream
      await (window.omega as any).ai.pentestScan({ url, scanType })
    } catch (err) {
      setMessages(prev => [...prev, {
        id: `m-${Date.now()}-e`, role: 'assistant',
        content: `**Error:** ${String(err)}`, timestamp: Date.now()
      }])
      setScanning(false)
    }
  }, [scanUrl, scanType, scanning, cliStatus])

  const stopScan = useCallback(async () => {
    await (window.omega as any).ai.stop()
    setScanning(false)
    setLoading(false)
    setStreamContent('')
  }, [])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      if (mode === 'scan') startScan()
      else sendMessage(input)
    }
  }, [input, sendMessage, startScan, mode])

  const handleQuickAction = (key: string) => {
    setQuickOpen(false)
    setMode('chat')
    const prompts: Record<string, string> = {
      xss: 'Generate top 20 XSS payloads with WAF bypass variants. Include reflected, stored, and DOM-based.',
      sqli: 'Generate top 20 SQL injection payloads for MySQL, PostgreSQL, and MSSQL. Include union, blind, and error-based.',
      ssrf: 'Generate SSRF payloads including cloud metadata endpoints (AWS/GCP/Azure), internal IP scanning, and protocol smuggling.',
    }
    sendMessage(prompts[key] || `Generate ${key} payloads for web pentesting.`)
  }

  if (!aiPanelOpen) return null

  return (
    <div className="w-[400px] flex-shrink-0 border-l border-border bg-surface-0 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface-1 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-accent/20 to-purple-500/20 flex items-center justify-center">
            <Bot size={14} className="text-accent" />
          </div>
          <span className="text-xs font-semibold text-text-primary">AI Pentest</span>
          {cliStatus?.available && (
            <span className="w-1.5 h-1.5 rounded-full bg-green-400" title="Claude CLI Connected" />
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => { setMessages([]); setInput(''); setStreamContent(''); setScanUrl('') }}
            className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-text-secondary transition-colors"
            title="Clear"
          >
            <Trash2 size={12} />
          </button>
          <button
            onClick={toggleAIPanel}
            className="p-1 rounded hover:bg-surface-2 text-text-muted hover:text-text-secondary transition-colors"
            title="Close"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex border-b border-border bg-surface-1 flex-shrink-0">
        <button
          onClick={() => setMode('scan')}
          className={cn(
            'flex-1 py-1.5 text-2xs font-medium transition-colors flex items-center justify-center gap-1',
            mode === 'scan' ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-secondary'
          )}
        >
          <Crosshair size={10} /> Auto Scan
        </button>
        <button
          onClick={() => setMode('chat')}
          className={cn(
            'flex-1 py-1.5 text-2xs font-medium transition-colors flex items-center justify-center gap-1',
            mode === 'chat' ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-secondary'
          )}
        >
          <Bot size={10} /> Chat
        </button>
      </div>

      {/* CLI Not Found */}
      {cliChecked && !cliStatus?.available ? (
        <div className="flex-1 flex flex-col items-center justify-center p-4 gap-3">
          <AlertTriangle size={24} className="text-orange-400" />
          <p className="text-xs text-text-secondary text-center">Claude Code CLI not found</p>
          <code className="text-2xs font-mono bg-surface-1 px-2 py-1 rounded text-accent">
            npm i -g @anthropic-ai/claude-code
          </code>
          <button
            onClick={() => {
              setCLIChecked(false)
              ;(window.omega as any).ai.status().then((res: any) => {
                if (res.success && res.data) setCLIStatus(res.data)
                setCLIChecked(true)
              }).catch(() => setCLIChecked(true))
            }}
            className="text-2xs text-accent hover:underline"
          >
            Re-check
          </button>
        </div>
      ) : (
        <>
          {/* Scan URL Bar (scan mode only) */}
          {mode === 'scan' && (
            <div className="px-3 py-2 border-b border-border bg-surface-1 flex-shrink-0 space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg overflow-hidden focus-within:border-accent">
                  <span className="pl-2 text-text-muted"><Search size={12} /></span>
                  <input
                    type="text"
                    value={scanUrl}
                    onChange={(e) => setScanUrl(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') startScan() }}
                    placeholder="Enter target URL..."
                    className="flex-1 px-2 py-1.5 bg-transparent text-2xs text-text-primary placeholder-text-muted focus:outline-none font-mono"
                    disabled={scanning}
                  />
                </div>
                {scanning ? (
                  <button
                    onClick={stopScan}
                    className="p-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors flex-shrink-0"
                    title="Stop scan"
                  >
                    <StopCircle size={14} />
                  </button>
                ) : (
                  <button
                    onClick={startScan}
                    disabled={!scanUrl.trim() || !cliStatus?.available}
                    className={cn(
                      'p-1.5 rounded-lg transition-all flex-shrink-0',
                      scanUrl.trim()
                        ? 'bg-accent hover:bg-accent-hover text-white'
                        : 'bg-surface-2 text-text-muted cursor-not-allowed'
                    )}
                    title="Start scan"
                  >
                    <Zap size={14} />
                  </button>
                )}
              </div>
              {/* Scan Type Selector */}
              <div className="grid grid-cols-4 gap-1">
                {SCAN_TYPES.map(s => (
                  <button
                    key={s.key}
                    onClick={() => setScanType(s.key)}
                    disabled={scanning}
                    className={cn(
                      'flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-md text-center transition-colors',
                      scanType === s.key
                        ? 'bg-accent/15 text-accent border border-accent/30'
                        : 'bg-surface-0 text-text-muted hover:text-text-secondary border border-transparent hover:border-border'
                    )}
                  >
                    <s.icon size={12} />
                    <span className="text-[9px] font-medium leading-tight">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3" style={{ minHeight: 0 }}>
            {messages.length === 0 && !streamContent && (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                {mode === 'scan' ? (
                  <>
                    <Shield size={28} className="text-accent/40" />
                    <p className="text-xs text-text-muted">Enter a target URL above and click scan</p>
                    <p className="text-[9px] text-text-muted">Uses nmap, gobuster, nikto, and more via kali-tools</p>
                  </>
                ) : (
                  <>
                    <Sparkles size={28} className="text-accent/40" />
                    <p className="text-xs text-text-muted">Ask about web security or generate payloads</p>
                    <div className="grid grid-cols-3 gap-1.5 w-full mt-2">
                      {QUICK_ACTIONS.map(a => (
                        <button
                          key={a.key}
                          onClick={() => handleQuickAction(a.key)}
                          className="flex items-center gap-1 px-2 py-1.5 bg-surface-1 border border-border rounded-md text-2xs text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors"
                        >
                          <a.icon size={10} className="text-accent flex-shrink-0" />
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {messages.map(msg => (
              <div key={msg.id} className={cn('flex gap-2', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                {msg.role === 'assistant' && (
                  <div className="w-5 h-5 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Bot size={10} className="text-accent" />
                  </div>
                )}
                <div className={cn(
                  'max-w-[88%] rounded-lg px-2.5 py-1.5 text-2xs leading-4',
                  msg.role === 'user'
                    ? 'bg-accent text-white'
                    : 'bg-surface-1 border border-border text-text-secondary'
                )}>
                  {msg.role === 'assistant' ? formatContent(msg.content) : formatContent(msg.content)}
                </div>
                {msg.role === 'user' && (
                  <div className="w-5 h-5 rounded-full bg-surface-2 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <User size={10} className="text-text-muted" />
                  </div>
                )}
              </div>
            ))}

            {/* Streaming content */}
            {(scanning || loading) && streamContent && (
              <div className="flex gap-2 items-start">
                <div className="w-5 h-5 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot size={10} className="text-accent" />
                </div>
                <div className="max-w-[88%] bg-surface-1 border border-border rounded-lg px-2.5 py-1.5 text-2xs leading-4 text-text-secondary">
                  {formatContent(streamContent)}
                  <span className="inline-block w-1.5 h-3 bg-accent/60 animate-pulse ml-0.5 align-middle" />
                </div>
              </div>
            )}

            {/* Loading without stream content */}
            {(scanning || loading) && !streamContent && (
              <div className="flex gap-2 items-start">
                <div className="w-5 h-5 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <Bot size={10} className="text-accent" />
                </div>
                <div className="bg-surface-1 border border-border rounded-lg px-2.5 py-2 flex items-center gap-2">
                  <Loader2 size={12} className="animate-spin text-accent" />
                  <span className="text-2xs text-text-muted">
                    {scanning ? 'Running scan tools...' : 'Thinking...'}
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Chat Input (chat mode) */}
          {mode === 'chat' && (
            <div className="border-t border-border bg-surface-1 px-2 py-2 flex-shrink-0">
              <div className="flex items-end gap-1.5">
                <div className="relative" ref={quickRef}>
                  <button
                    onClick={() => setQuickOpen(!quickOpen)}
                    className="p-1.5 rounded hover:bg-surface-2 text-text-muted hover:text-accent transition-colors"
                    title="Quick actions"
                  >
                    <Zap size={14} />
                  </button>
                  {quickOpen && (
                    <div className="absolute bottom-full left-0 mb-1 w-44 bg-surface-1 border border-border rounded-lg shadow-xl py-1 z-50">
                      {QUICK_ACTIONS.map(a => (
                        <button
                          key={a.key}
                          onClick={() => handleQuickAction(a.key)}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-2xs text-text-secondary hover:bg-surface-2 hover:text-text-primary"
                        >
                          <a.icon size={11} className="text-accent" />
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value)
                    e.target.style.height = 'auto'
                    e.target.style.height = Math.min(e.target.scrollHeight, 100) + 'px'
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about security..."
                  className="flex-1 px-2.5 py-1.5 bg-surface-0 border border-border rounded-lg text-2xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent resize-none leading-4"
                  style={{ minHeight: '30px', maxHeight: '100px' }}
                  rows={1}
                  disabled={loading || scanning || !cliStatus?.available}
                />
                <button
                  onClick={() => sendMessage(input)}
                  disabled={!input.trim() || loading || scanning || !cliStatus?.available}
                  className={cn(
                    'p-1.5 rounded-lg transition-all flex-shrink-0',
                    input.trim() && !loading && !scanning
                      ? 'bg-accent hover:bg-accent-hover text-white'
                      : 'bg-surface-2 text-text-muted cursor-not-allowed'
                  )}
                >
                  {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                </button>
              </div>
              <div className="text-center mt-1">
                <span className="text-[9px] text-text-muted">Ctrl+Enter to send</span>
              </div>
            </div>
          )}

          {/* Scan status bar (scan mode, when scanning) */}
          {mode === 'scan' && scanning && (
            <div className="border-t border-border bg-surface-1 px-3 py-2 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Loader2 size={12} className="animate-spin text-accent" />
                  <span className="text-2xs text-text-secondary">Scanning {scanUrl}...</span>
                </div>
                <button
                  onClick={stopScan}
                  className="text-2xs text-red-400 hover:text-red-300 flex items-center gap-1"
                >
                  <StopCircle size={10} /> Stop
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
