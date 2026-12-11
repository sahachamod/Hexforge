import React, { useState, useCallback, useEffect, useRef } from 'react'
import {
  Bot, User, Send, Loader2, Copy, Check, Trash2, Plus,
  Terminal, Zap, AlertTriangle, Sparkles, Code2, Globe,
  KeyRound, FolderSearch, FileText, Shield, ChevronDown,
  MessageSquare
} from 'lucide-react'
import { cn } from '../../lib/utils'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
}

interface Conversation {
  id: string
  name: string
  messages: ChatMessage[]
  createdAt: number
}

interface CLIStatus {
  available: boolean
  path: string | null
  version: string | null
}

const SYSTEM_PROMPT = `You are HexForge AI — the built-in penetration testing assistant for HexForge, a professional web application security testing suite. You are an expert in:

- OWASP Top 10 vulnerabilities (Injection, Broken Auth, XSS, SSRF, IDOR, Security Misconfiguration, etc.)
- Web application security testing methodologies
- API security testing (REST, GraphQL, gRPC)
- Authentication and session management attacks
- Business logic vulnerabilities
- Client-side attacks (DOM XSS, prototype pollution, postMessage abuse)
- Server-side attacks (SSRF, XXE, command injection, path traversal)
- Modern web framework vulnerabilities
- WAF bypass techniques
- Payload crafting and encoding

When analyzing HTTP requests/responses:
1. Identify potential vulnerability classes based on the endpoint, parameters, and headers
2. Suggest specific test payloads with explanations
3. Note interesting headers, cookies, or tokens that could be exploited
4. Recommend HexForge tools to use (Repeater, Intruder, Scanner)

Format your responses with clear sections using markdown. Use code blocks for payloads, requests, and technical details. Be thorough but concise.`

const PAYLOAD_TYPES = [
  { key: 'xss', label: 'XSS Payloads', icon: Code2, color: 'text-orange-400', desc: 'Cross-site scripting attack vectors' },
  { key: 'sqli', label: 'SQL Injection', icon: Terminal, color: 'text-red-400', desc: 'Database injection payloads' },
  { key: 'ssrf', label: 'SSRF', icon: Globe, color: 'text-blue-400', desc: 'Server-side request forgery' },
  { key: 'idor', label: 'IDOR', icon: KeyRound, color: 'text-purple-400', desc: 'Insecure direct object reference' },
  { key: 'cmdi', label: 'Command Injection', icon: Terminal, color: 'text-red-500', desc: 'OS command injection payloads' },
  { key: 'path', label: 'Path Traversal', icon: FolderSearch, color: 'text-yellow-400', desc: 'Directory traversal / LFI' },
  { key: 'xxe', label: 'XXE', icon: FileText, color: 'text-cyan-400', desc: 'XML external entity injection' },
]

const QUICK_PROMPTS = [
  { label: 'OWASP Top 10 Checklist', prompt: 'Give me a comprehensive OWASP Top 10 testing checklist with specific test cases and payloads for each category.' },
  { label: 'API Security Testing', prompt: 'How should I approach API security testing? Give me a methodology with specific tests for REST and GraphQL APIs.' },
  { label: 'Auth Bypass Techniques', prompt: 'List authentication and authorization bypass techniques with specific payloads and test cases.' },
  { label: 'WAF Bypass Methods', prompt: 'What are the most effective WAF bypass techniques? Provide payloads organized by WAF type.' },
]

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="my-2 rounded-lg overflow-hidden border border-border">
      <div className="flex items-center justify-between px-3 py-1.5 bg-surface-2 text-xs text-text-muted">
        <span className="font-mono">{lang || 'code'}</span>
        <button
          onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
          className="flex items-center gap-1 hover:text-text-secondary text-2xs"
        >
          {copied ? <><Check size={10} /> Copied</> : <><Copy size={10} /> Copy</>}
        </button>
      </div>
      <pre className="p-3 text-xs font-mono bg-surface-0 overflow-x-auto text-text-secondary leading-5 max-h-[400px] overflow-y-auto">{code}</pre>
    </div>
  )
}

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

export function AIChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([
    { id: 'default', name: 'New Chat', messages: [], createdAt: Date.now() }
  ])
  const [activeConvId, setActiveConvId] = useState('default')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [cliStatus, setCLIStatus] = useState<CLIStatus | null>(null)
  const [cliChecked, setCLIChecked] = useState(false)
  const [payloadDropdown, setPayloadDropdown] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const payloadRef = useRef<HTMLDivElement>(null)

  const activeConv = conversations.find(c => c.id === activeConvId) || conversations[0]
  const messages = activeConv?.messages || []

  useEffect(() => {
    (window.omega as any).ai.status().then((res: any) => {
      if (res.success && res.data) setCLIStatus(res.data)
      setCLIChecked(true)
    }).catch(() => setCLIChecked(true))
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, loading])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (payloadRef.current && !payloadRef.current.contains(e.target as Node)) setPayloadDropdown(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const updateConversation = useCallback((convId: string, newMessages: ChatMessage[]) => {
    setConversations(prev => prev.map(c =>
      c.id === convId ? { ...c, messages: newMessages } : c
    ))
  }, [])

  const sendMessage = useCallback(async (content: string) => {
    if (!content.trim() || loading || !cliStatus?.available) return

    const userMsg: ChatMessage = { id: `msg-${Date.now()}-u`, role: 'user', content: content.trim(), timestamp: Date.now() }
    const updated = [...messages, userMsg]
    updateConversation(activeConvId, updated)
    setInput('')
    setLoading(true)

    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    try {
      const apiMessages = updated.map(m => ({ role: m.role, content: m.content }))
      const result = await (window.omega as any).ai.chat({ messages: apiMessages, systemPrompt: SYSTEM_PROMPT })

      if (result.success && result.data) {
        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`, role: 'assistant',
          content: result.data.content, timestamp: Date.now()
        }
        updateConversation(activeConvId, [...updated, assistantMsg])

        if (activeConv?.name === 'New Chat' && updated.length <= 1) {
          const summary = content.trim().slice(0, 40) + (content.trim().length > 40 ? '...' : '')
          setConversations(prev => prev.map(c => c.id === activeConvId ? { ...c, name: summary } : c))
        }
      } else {
        updateConversation(activeConvId, [...updated, {
          id: `msg-${Date.now()}-e`, role: 'assistant',
          content: `**Error:** ${result.error || 'Failed to get response'}`, timestamp: Date.now()
        }])
      }
    } catch (err) {
      updateConversation(activeConvId, [...updated, {
        id: `msg-${Date.now()}-e`, role: 'assistant',
        content: `**Error:** ${String(err)}`, timestamp: Date.now()
      }])
    } finally {
      setLoading(false)
    }
  }, [loading, cliStatus, messages, activeConvId, activeConv, updateConversation])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      sendMessage(input)
    }
  }, [input, sendMessage])

  const newConversation = useCallback(() => {
    const id = `conv-${Date.now()}`
    setConversations(prev => [{ id, name: 'New Chat', messages: [], createdAt: Date.now() }, ...prev])
    setActiveConvId(id)
    setInput('')
  }, [])

  const deleteConversation = useCallback((id: string) => {
    setConversations(prev => {
      const filtered = prev.filter(c => c.id !== id)
      if (filtered.length === 0) {
        const newConv = { id: 'default', name: 'New Chat', messages: [], createdAt: Date.now() }
        setActiveConvId('default')
        return [newConv]
      }
      if (activeConvId === id) setActiveConvId(filtered[0].id)
      return filtered
    })
  }, [activeConvId])

  const generatePayloads = (type: string) => {
    setPayloadDropdown(false)
    const prompts: Record<string, string> = {
      xss: 'Generate a comprehensive XSS payload list for web application testing. Include reflected, stored, DOM XSS, filter bypass, event handler, SVG/IMG/IFRAME based, polyglot, and encoded variants. Organize by category with explanations.',
      sqli: 'Generate comprehensive SQL injection payloads. Include union-based, boolean blind, time-based blind, error-based, stacked queries for MySQL/PostgreSQL/MSSQL/Oracle/SQLite. Include WAF bypass and auth bypass payloads.',
      ssrf: 'Generate SSRF payloads. Include internal IP scanning, cloud metadata endpoints (AWS/GCP/Azure), protocol smuggling (gopher/dict/file), DNS rebinding, redirect-based SSRF, and filter bypass techniques.',
      idor: 'Generate IDOR testing payloads and techniques. Include numeric ID manipulation, UUID prediction, horizontal/vertical privilege escalation, mass assignment, GraphQL IDOR patterns.',
      cmdi: 'Generate Command Injection payloads for Linux and Windows. Include blind injection (sleep/ping/DNS), filter bypass, out-of-band exfiltration, and context-specific payloads for PHP/Python/Node.js.',
      path: 'Generate Path Traversal/LFI payloads. Include basic traversal, encoded variants, null byte injection, PHP wrappers, Windows/Linux sensitive file paths, WAF evasion.',
      xxe: 'Generate XXE payloads. Include basic file read, blind XXE with OOB exfiltration, DTD parameter entities, error-based XXE, XXE in SOAP/SVG/DOCX, and filter bypass.',
    }
    sendMessage(prompts[type] || `Generate comprehensive ${type} payloads for web application penetration testing.`)
  }

  if (cliChecked && !cliStatus?.available) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8">
        <Terminal size={40} className="text-orange-400" />
        <h2 className="text-lg font-bold text-text-primary">Claude Code CLI Required</h2>
        <p className="text-sm text-text-secondary text-center max-w-md">
          AI Chat uses your local Claude Code CLI. Install it to get started.
        </p>
        <code className="px-4 py-2 bg-surface-1 border border-border rounded-lg text-sm font-mono text-accent">
          npm install -g @anthropic-ai/claude-code
        </code>
      </div>
    )
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Sidebar - Conversations */}
      <div className="w-56 flex-shrink-0 border-r border-border bg-surface-1 flex flex-col">
        <div className="p-3 border-b border-border">
          <button
            onClick={newConversation}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors"
          >
            <Plus size={14} /> New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-1" style={{ minHeight: 0 }}>
          {conversations.map(conv => (
            <div
              key={conv.id}
              onClick={() => setActiveConvId(conv.id)}
              className={cn(
                'group flex items-center gap-2 px-3 py-2 mx-1 rounded-md cursor-pointer transition-colors',
                conv.id === activeConvId
                  ? 'bg-accent/10 text-accent'
                  : 'text-text-muted hover:bg-surface-2 hover:text-text-secondary'
              )}
            >
              <MessageSquare size={12} className="flex-shrink-0" />
              <span className="text-xs truncate flex-1">{conv.name}</span>
              <button
                onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id) }}
                className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-red-400 transition-all"
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>

        {/* Quick Payload Generator */}
        <div className="border-t border-border p-3 space-y-1.5" ref={payloadRef}>
          <div className="text-2xs font-semibold text-text-muted uppercase tracking-wider mb-2">Payload Generator</div>
          <div className="relative">
            <button
              onClick={() => setPayloadDropdown(!payloadDropdown)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-surface-0 border border-border rounded-md text-xs text-text-secondary hover:border-accent transition-colors"
            >
              <span className="flex items-center gap-1.5"><Shield size={11} className="text-accent" /> Generate Payloads</span>
              <ChevronDown size={10} />
            </button>
            {payloadDropdown && (
              <div className="absolute bottom-full left-0 mb-1 w-full bg-surface-2 border border-border rounded-lg shadow-xl py-1 z-50 max-h-64 overflow-y-auto">
                {PAYLOAD_TYPES.map(p => (
                  <button
                    key={p.key}
                    onClick={() => generatePayloads(p.key)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:bg-surface-3 hover:text-text-primary transition-colors"
                  >
                    <p.icon size={12} className={p.color} />
                    <div className="text-left">
                      <div className="font-medium">{p.label}</div>
                      <div className="text-2xs text-text-muted">{p.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-6 p-8">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent/20 to-purple-500/20 flex items-center justify-center">
                <Bot size={30} className="text-accent" />
              </div>
              <div className="text-center space-y-1">
                <h2 className="text-lg font-bold text-text-primary">HexForge AI Chat</h2>
                <p className="text-sm text-text-secondary">Web application security expert at your service</p>
              </div>
              <div className="grid grid-cols-2 gap-2 max-w-lg w-full">
                {QUICK_PROMPTS.map((qp, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(qp.prompt)}
                    className="text-left p-3 bg-surface-1 border border-border rounded-lg hover:border-accent/30 hover:bg-surface-2 transition-colors"
                  >
                    <div className="text-xs font-medium text-text-primary">{qp.label}</div>
                    <div className="text-2xs text-text-muted mt-0.5 line-clamp-2">{qp.prompt.slice(0, 60)}...</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-4 py-4 space-y-4">
              {messages.map(msg => (
                <div key={msg.id} className={cn('flex gap-3', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  {msg.role === 'assistant' && (
                    <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0 mt-1">
                      <Bot size={14} className="text-accent" />
                    </div>
                  )}
                  <div className={cn(
                    'max-w-[80%] rounded-xl px-4 py-2.5 text-sm leading-6',
                    msg.role === 'user'
                      ? 'bg-accent text-white'
                      : 'bg-surface-1 border border-border text-text-secondary'
                  )}>
                    {msg.role === 'assistant' ? formatContent(msg.content) : msg.content}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-7 h-7 rounded-lg bg-surface-2 flex items-center justify-center flex-shrink-0 mt-1">
                      <User size={14} className="text-text-muted" />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex gap-3 items-start">
                  <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                    <Bot size={14} className="text-accent" />
                  </div>
                  <div className="bg-surface-1 border border-border rounded-xl px-4 py-3 flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-accent" />
                    <span className="text-xs text-text-muted">Thinking...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t border-border bg-surface-1 px-4 py-3 flex-shrink-0">
          <div className="flex items-end gap-3 max-w-3xl mx-auto">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = Math.min(e.target.scrollHeight, 150) + 'px'
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask about vulnerabilities, request payloads, or paste a request to analyze..."
              className="flex-1 px-4 py-2.5 bg-surface-0 border border-border rounded-xl text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent resize-none leading-5"
              style={{ minHeight: '44px', maxHeight: '150px' }}
              rows={1}
              disabled={loading || !cliStatus?.available}
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || loading || !cliStatus?.available}
              className={cn(
                'flex items-center justify-center w-11 h-11 rounded-xl transition-all flex-shrink-0',
                input.trim() && !loading
                  ? 'bg-accent hover:bg-accent-hover text-white'
                  : 'bg-surface-2 text-text-muted cursor-not-allowed'
              )}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </div>
          <div className="text-center mt-1.5">
            <span className="text-[10px] text-text-muted">Ctrl+Enter to send • Powered by Claude Code CLI</span>
          </div>
        </div>
      </div>
    </div>
  )
}
