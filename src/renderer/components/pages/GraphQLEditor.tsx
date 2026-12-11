import React, { useState, useCallback, useRef } from 'react'
import {
  Send, Play, Search, Clock, Copy, Check, Trash2, ChevronDown, ChevronRight,
  Plus, X, Key, Globe, BookOpen, RotateCcw, Download, Eye, EyeOff,
  Code2, Database, FileJson, List, Braces, Loader2, AlertTriangle,
  Save, FolderOpen, Zap, Shield, Hash, Type as TypeIcon
} from 'lucide-react'
import { cn } from '../../lib/utils'

interface Header { key: string; value: string; enabled: boolean }
interface HistoryEntry { id: number; query: string; variables: string; endpoint: string; timestamp: number; status: number | null; duration: number | null }
interface SchemaType { name: string; kind: string; fields?: { name: string; type: string; args: { name: string; type: string }[] }[]; enumValues?: { name: string }[]; inputFields?: { name: string; type: string }[] }
interface QueryTemplate { name: string; query: string; variables?: string }

const INTROSPECTION_QUERY = `{
  __schema {
    types {
      name
      kind
      fields {
        name
        type { name kind ofType { name kind ofType { name kind } } }
        args { name type { name kind ofType { name kind } } }
      }
      enumValues { name }
      inputFields { name type { name kind ofType { name kind } } }
    }
    queryType { name }
    mutationType { name }
    subscriptionType { name }
  }
}`

const DEFAULT_TEMPLATES: QueryTemplate[] = [
  { name: 'Introspection', query: INTROSPECTION_QUERY },
  { name: 'List Types', query: `{ __schema { types { name kind description } } }` },
  { name: 'Type Fields', query: `query TypeFields($name: String!) {\n  __type(name: $name) {\n    name\n    fields {\n      name\n      type { name kind ofType { name } }\n    }\n  }\n}`, variables: '{\n  "name": "Query"\n}' },
  { name: 'Query Type', query: `{ __schema { queryType { name fields { name type { name } args { name type { name } } } } } }` },
]

function resolveTypeName(t: any): string {
  if (!t) return 'Unknown'
  if (t.name) return t.name
  if (t.kind === 'NON_NULL') return `${resolveTypeName(t.ofType)}!`
  if (t.kind === 'LIST') return `[${resolveTypeName(t.ofType)}]`
  return t.kind || 'Unknown'
}

function highlightGraphQL(code: string): React.ReactNode {
  const keywords = /\b(query|mutation|subscription|fragment|on|type|input|enum|scalar|interface|union|extend|schema|directive)\b/g
  const builtins = /\b(String|Int|Float|Boolean|ID|true|false|null)\b/g
  const directives = /@\w+/g
  const comments = /#.*/g
  const variables = /\$\w+/g

  const parts: { start: number; end: number; cls: string }[] = []
  let m: RegExpExecArray | null

  for (const [rx, cls] of [
    [comments, 'text-text-muted italic'],
    [keywords, 'text-purple-400 font-semibold'],
    [builtins, 'text-blue-400'],
    [directives, 'text-yellow-400'],
    [variables, 'text-green-400'],
  ] as [RegExp, string][]) {
    rx.lastIndex = 0
    while ((m = rx.exec(code)) !== null) {
      parts.push({ start: m.index, end: m.index + m[0].length, cls })
    }
  }

  parts.sort((a, b) => a.start - b.start)

  const merged: typeof parts = []
  for (const p of parts) {
    if (merged.length && p.start < merged[merged.length - 1].end) continue
    merged.push(p)
  }

  const result: React.ReactNode[] = []
  let idx = 0
  for (const p of merged) {
    if (p.start > idx) result.push(<span key={idx}>{code.slice(idx, p.start)}</span>)
    result.push(<span key={p.start} className={p.cls}>{code.slice(p.start, p.end)}</span>)
    idx = p.end
  }
  if (idx < code.length) result.push(<span key={idx}>{code.slice(idx)}</span>)
  return result
}

function KindIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'OBJECT': return <Braces size={12} className="text-blue-400" />
    case 'INPUT_OBJECT': return <FileJson size={12} className="text-green-400" />
    case 'ENUM': return <List size={12} className="text-yellow-400" />
    case 'SCALAR': return <Hash size={12} className="text-purple-400" />
    case 'INTERFACE': return <Shield size={12} className="text-cyan-400" />
    case 'UNION': return <Zap size={12} className="text-orange-400" />
    default: return <TypeIcon size={12} className="text-text-muted" />
  }
}

export function GraphQLEditor() {
  const [endpoint, setEndpoint] = useState('https://api.example.com/graphql')
  const [method, setMethod] = useState<'POST' | 'GET'>('POST')
  const [query, setQuery] = useState('{\n  \n}')
  const [variables, setVariables] = useState('{}')
  const [headers, setHeaders] = useState<Header[]>([
    { key: 'Content-Type', value: 'application/json', enabled: true },
  ])
  const [bearerToken, setBearerToken] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showAuth, setShowAuth] = useState(false)
  const [showHeaders, setShowHeaders] = useState(false)
  const [showVariables, setShowVariables] = useState(true)
  const [response, setResponse] = useState('')
  const [responseStatus, setResponseStatus] = useState<number | null>(null)
  const [responseTime, setResponseTime] = useState<number | null>(null)
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [schemaTypes, setSchemaTypes] = useState<SchemaType[]>([])
  const [expandedType, setExpandedType] = useState<string | null>(null)
  const [rightTab, setRightTab] = useState<'response' | 'schema' | 'history'>('response')
  const [copied, setCopied] = useState(false)
  const [showResponseHeaders, setShowResponseHeaders] = useState(false)
  const [schemaFilter, setSchemaFilter] = useState('')
  const [templates] = useState<QueryTemplate[]>(DEFAULT_TEMPLATES)
  const [splitPos, setSplitPos] = useState(50)
  const splitRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {}
    headers.filter(x => x.enabled && x.key).forEach(x => { h[x.key] = x.value })
    if (bearerToken) h['Authorization'] = `Bearer ${bearerToken}`
    if (apiKey) h['X-API-Key'] = apiKey
    return h
  }, [headers, bearerToken, apiKey])

  const executeQuery = useCallback(async (q?: string, v?: string) => {
    const queryStr = q || query
    const varsStr = v || variables
    if (!endpoint.trim()) return

    setLoading(true)
    setError('')
    const start = Date.now()

    try {
      let parsedVars = {}
      try { parsedVars = JSON.parse(varsStr) } catch {}

      const h = buildHeaders()
      let res: Response

      if (method === 'POST') {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ query: queryStr, variables: parsedVars }),
        })
      } else {
        const params = new URLSearchParams({ query: queryStr, variables: JSON.stringify(parsedVars) })
        res = await fetch(`${endpoint}?${params}`, { headers: h })
      }

      const duration = Date.now() - start
      const text = await res.text()
      let formatted = text
      try { formatted = JSON.stringify(JSON.parse(text), null, 2) } catch {}

      const resHeaders: Record<string, string> = {}
      res.headers.forEach((val, key) => { resHeaders[key] = val })

      setResponse(formatted)
      setResponseStatus(res.status)
      setResponseTime(duration)
      setResponseHeaders(resHeaders)

      setHistory(prev => [{
        id: Date.now(),
        query: queryStr,
        variables: varsStr,
        endpoint,
        timestamp: Date.now(),
        status: res.status,
        duration,
      }, ...prev].slice(0, 50))

      // Auto-parse schema if introspection response
      try {
        const json = JSON.parse(text)
        if (json.data?.__schema?.types) {
          setSchemaTypes(json.data.__schema.types.filter((t: any) => !t.name.startsWith('__')))
        }
      } catch {}

    } catch (e) {
      setError((e as Error).message)
      setResponseStatus(null)
      setResponseTime(Date.now() - start)
    } finally {
      setLoading(false)
    }
  }, [endpoint, method, query, variables, buildHeaders])

  const introspect = useCallback(() => {
    setQuery(INTROSPECTION_QUERY)
    setRightTab('schema')
    executeQuery(INTROSPECTION_QUERY, '{}')
  }, [executeQuery])

  const handleSplitDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragging.current = true
    const container = splitRef.current
    if (!container) return

    const onMove = (ev: MouseEvent) => {
      if (!dragging.current || !container) return
      const rect = container.getBoundingClientRect()
      const pct = ((ev.clientX - rect.left) / rect.width) * 100
      setSplitPos(Math.max(25, Math.min(75, pct)))
    }
    const onUp = () => { dragging.current = false; document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [])

  const copyResponse = () => {
    navigator.clipboard.writeText(response)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const addHeader = () => setHeaders(prev => [...prev, { key: '', value: '', enabled: true }])

  const filteredSchemaTypes = schemaTypes.filter(t =>
    !schemaFilter || t.name.toLowerCase().includes(schemaFilter.toLowerCase())
  )

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4 py-3 space-y-2">
        <div className="flex items-center gap-2">
          {/* Method */}
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'POST' | 'GET')}
            className="bg-surface-2 border border-border rounded-lg px-2 py-2 text-xs font-mono text-accent focus:outline-none focus:border-accent"
          >
            <option value="POST">POST</option>
            <option value="GET">GET</option>
          </select>

          {/* Endpoint */}
          <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg overflow-hidden focus-within:border-accent transition-colors">
            <span className="pl-3 text-text-muted"><Globe size={14} /></span>
            <input
              type="text"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') executeQuery() }}
              placeholder="https://api.example.com/graphql"
              className="flex-1 px-3 py-2 bg-transparent text-sm text-text-primary placeholder-text-muted focus:outline-none font-mono"
            />
          </div>

          {/* Execute */}
          <button
            onClick={() => executeQuery()}
            disabled={loading || !endpoint.trim()}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
              loading ? 'bg-surface-2 text-text-muted' : 'bg-accent hover:bg-accent-hover text-white'
            )}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            Execute
          </button>

          {/* Introspect */}
          <button
            onClick={introspect}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-purple-500/10 border border-purple-500/20 text-purple-400 hover:bg-purple-500/20 rounded-lg text-xs font-medium transition-colors"
          >
            <Database size={13} /> Introspect
          </button>
        </div>

        {/* Toggles Row */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAuth(!showAuth)}
            className={cn('flex items-center gap-1 px-2.5 py-1 rounded text-2xs border transition-colors', showAuth ? 'bg-accent/10 text-accent border-accent/20' : 'bg-surface-2 text-text-muted border-transparent hover:border-border')}
          >
            <Key size={10} /> Auth {bearerToken || apiKey ? <Check size={9} className="text-green-400" /> : null}
          </button>
          <button
            onClick={() => setShowHeaders(!showHeaders)}
            className={cn('flex items-center gap-1 px-2.5 py-1 rounded text-2xs border transition-colors', showHeaders ? 'bg-accent/10 text-accent border-accent/20' : 'bg-surface-2 text-text-muted border-transparent hover:border-border')}
          >
            <FileJson size={10} /> Headers ({headers.filter(h => h.enabled && h.key).length})
          </button>

          {/* Templates */}
          <div className="ml-2 flex items-center gap-1">
            <BookOpen size={10} className="text-text-muted" />
            {templates.map(t => (
              <button
                key={t.name}
                onClick={() => { setQuery(t.query); if (t.variables) setVariables(t.variables) }}
                className="px-2 py-0.5 bg-surface-2 hover:bg-surface-0 border border-border rounded text-2xs text-text-muted hover:text-text-secondary transition-colors"
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>

        {/* Auth Panel */}
        {showAuth && (
          <div className="flex items-center gap-3 p-2 bg-surface-0 rounded-lg border border-border">
            <div className="flex items-center gap-2 flex-1">
              <span className="text-2xs text-text-muted whitespace-nowrap">Bearer:</span>
              <input
                type="password"
                value={bearerToken}
                onChange={(e) => setBearerToken(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="flex-1 px-2 py-1 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex items-center gap-2 flex-1">
              <span className="text-2xs text-text-muted whitespace-nowrap">API Key:</span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="flex-1 px-2 py-1 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        )}

        {/* Headers Panel */}
        {showHeaders && (
          <div className="p-2 bg-surface-0 rounded-lg border border-border space-y-1">
            {headers.map((h, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={h.enabled}
                  onChange={() => setHeaders(prev => prev.map((x, j) => j === i ? { ...x, enabled: !x.enabled } : x))}
                  className="accent-accent"
                />
                <input
                  value={h.key}
                  onChange={(e) => setHeaders(prev => prev.map((x, j) => j === i ? { ...x, key: e.target.value } : x))}
                  placeholder="Header name"
                  className="flex-1 px-2 py-1 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                />
                <input
                  value={h.value}
                  onChange={(e) => setHeaders(prev => prev.map((x, j) => j === i ? { ...x, value: e.target.value } : x))}
                  placeholder="Value"
                  className="flex-1 px-2 py-1 bg-surface-1 border border-border rounded text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                />
                <button onClick={() => setHeaders(prev => prev.filter((_, j) => j !== i))} className="text-text-muted hover:text-red-400"><X size={12} /></button>
              </div>
            ))}
            <button onClick={addHeader} className="flex items-center gap-1 text-2xs text-accent hover:text-accent-hover"><Plus size={10} /> Add Header</button>
          </div>
        )}
      </div>

      {/* Main Split Area */}
      <div ref={splitRef} className="flex-1 flex overflow-hidden" style={{ minHeight: 0 }}>
        {/* Left Panel — Query + Variables */}
        <div className="flex flex-col overflow-hidden" style={{ width: `${splitPos}%` }}>
          {/* Query Editor */}
          <div className="flex-1 flex flex-col overflow-hidden border-r border-border">
            <div className="flex items-center justify-between px-3 py-1.5 bg-surface-1 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-2">
                <Code2 size={12} className="text-accent" />
                <span className="text-xs font-medium text-text-primary">Query Editor</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setQuery('')}
                  className="p-1 text-text-muted hover:text-text-secondary rounded"
                  title="Clear"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
            <div className="flex-1 relative overflow-hidden">
              <textarea
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    executeQuery()
                  }
                  if (e.key === 'Tab') {
                    e.preventDefault()
                    const start = e.currentTarget.selectionStart
                    const end = e.currentTarget.selectionEnd
                    setQuery(query.substring(0, start) + '  ' + query.substring(end))
                    setTimeout(() => { e.currentTarget.selectionStart = e.currentTarget.selectionEnd = start + 2 }, 0)
                  }
                }}
                spellCheck={false}
                className="absolute inset-0 w-full h-full p-4 bg-surface-0 text-sm font-mono text-text-primary focus:outline-none resize-none leading-6 caret-accent"
                placeholder="# Write your GraphQL query here...&#10;{&#10;  &#10;}"
              />
              {/* Syntax highlight overlay */}
              <pre
                className="absolute inset-0 w-full h-full p-4 text-sm font-mono leading-6 pointer-events-none overflow-hidden whitespace-pre-wrap break-words"
                aria-hidden="true"
                style={{ color: 'transparent' }}
              >
                {highlightGraphQL(query)}
              </pre>
            </div>
          </div>

          {/* Variables Panel */}
          <div className="flex-shrink-0 border-r border-border">
            <button
              onClick={() => setShowVariables(!showVariables)}
              className="w-full flex items-center gap-2 px-3 py-1.5 bg-surface-1 border-b border-t border-border text-xs font-medium text-text-primary hover:bg-surface-2 transition-colors"
            >
              {showVariables ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <Braces size={12} className="text-green-400" />
              Variables
            </button>
            {showVariables && (
              <textarea
                value={variables}
                onChange={(e) => setVariables(e.target.value)}
                spellCheck={false}
                className="w-full h-28 p-3 bg-surface-0 text-xs font-mono text-text-primary focus:outline-none resize-none border-b border-border"
                placeholder='{ "key": "value" }'
              />
            )}
          </div>
        </div>

        {/* Resizer */}
        <div
          onMouseDown={handleSplitDrag}
          className="w-1 cursor-col-resize bg-border hover:bg-accent transition-colors flex-shrink-0"
        />

        {/* Right Panel — Response / Schema / History */}
        <div className="flex flex-col overflow-hidden" style={{ width: `${100 - splitPos}%` }}>
          {/* Tabs */}
          <div className="flex items-center bg-surface-1 border-b border-border flex-shrink-0">
            {(['response', 'schema', 'history'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setRightTab(tab)}
                className={cn(
                  'flex items-center gap-1.5 px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize',
                  rightTab === tab
                    ? 'text-accent border-accent bg-accent/5'
                    : 'text-text-muted border-transparent hover:text-text-secondary'
                )}
              >
                {tab === 'response' && <FileJson size={12} />}
                {tab === 'schema' && <Database size={12} />}
                {tab === 'history' && <Clock size={12} />}
                {tab}
                {tab === 'response' && responseStatus && (
                  <span className={cn('ml-1 px-1.5 py-0.5 rounded text-2xs font-mono', responseStatus < 300 ? 'bg-green-500/10 text-green-400' : responseStatus < 500 ? 'bg-yellow-500/10 text-yellow-400' : 'bg-red-500/10 text-red-400')}>
                    {responseStatus}
                  </span>
                )}
                {tab === 'schema' && schemaTypes.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded text-2xs bg-purple-500/10 text-purple-400">{schemaTypes.length}</span>
                )}
                {tab === 'history' && history.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 rounded text-2xs bg-surface-2 text-text-muted">{history.length}</span>
                )}
              </button>
            ))}

            {/* Response actions */}
            {rightTab === 'response' && response && (
              <div className="ml-auto flex items-center gap-1 pr-2">
                {responseTime !== null && (
                  <span className="text-2xs text-text-muted font-mono">{responseTime}ms</span>
                )}
                <button onClick={() => setShowResponseHeaders(!showResponseHeaders)} className={cn('p-1 rounded text-text-muted hover:text-text-secondary', showResponseHeaders && 'text-accent')}>
                  <Eye size={11} />
                </button>
                <button onClick={copyResponse} className="p-1 rounded text-text-muted hover:text-text-secondary">
                  {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                </button>
              </div>
            )}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
            {/* Response Tab */}
            {rightTab === 'response' && (
              <div className="h-full flex flex-col">
                {showResponseHeaders && Object.keys(responseHeaders).length > 0 && (
                  <div className="flex-shrink-0 p-3 bg-surface-1 border-b border-border">
                    <div className="text-2xs font-semibold text-text-muted mb-1">Response Headers</div>
                    {Object.entries(responseHeaders).map(([k, v]) => (
                      <div key={k} className="flex gap-2 text-2xs py-0.5">
                        <span className="text-accent font-mono">{k}:</span>
                        <span className="text-text-secondary font-mono truncate">{v}</span>
                      </div>
                    ))}
                  </div>
                )}

                {error && (
                  <div className="p-4 bg-red-500/10 border-b border-red-500/20">
                    <div className="flex items-center gap-2 text-red-400 text-xs">
                      <AlertTriangle size={14} />
                      <span className="font-medium">Error</span>
                    </div>
                    <p className="text-xs text-red-300 mt-1 font-mono">{error}</p>
                  </div>
                )}

                {loading && !response && (
                  <div className="flex items-center justify-center h-full gap-3 text-text-muted">
                    <Loader2 size={20} className="animate-spin text-accent" />
                    <span className="text-sm">Executing query...</span>
                  </div>
                )}

                {!response && !loading && !error && (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-text-muted">
                    <Send size={32} className="opacity-20" />
                    <p className="text-sm">Execute a query to see the response</p>
                    <p className="text-2xs">Ctrl+Enter to execute</p>
                  </div>
                )}

                {response && (
                  <pre className="flex-1 p-4 text-xs font-mono text-text-secondary leading-5 overflow-auto whitespace-pre-wrap break-words">
                    {response}
                  </pre>
                )}
              </div>
            )}

            {/* Schema Tab */}
            {rightTab === 'schema' && (
              <div className="h-full flex flex-col">
                {schemaTypes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-text-muted">
                    <Database size={32} className="opacity-20" />
                    <p className="text-sm">No schema loaded</p>
                    <button
                      onClick={introspect}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-500/10 border border-purple-500/20 text-purple-400 hover:bg-purple-500/20 rounded-lg text-xs font-medium transition-colors"
                    >
                      <Database size={13} /> Run Introspection
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex-shrink-0 p-2 border-b border-border bg-surface-1">
                      <div className="flex items-center gap-2 bg-surface-0 border border-border rounded-lg px-2">
                        <Search size={12} className="text-text-muted" />
                        <input
                          type="text"
                          value={schemaFilter}
                          onChange={(e) => setSchemaFilter(e.target.value)}
                          placeholder="Filter types..."
                          className="flex-1 py-1.5 bg-transparent text-xs text-text-primary focus:outline-none"
                        />
                        {schemaFilter && (
                          <button onClick={() => setSchemaFilter('')} className="text-text-muted hover:text-text-secondary"><X size={10} /></button>
                        )}
                      </div>
                      <div className="flex gap-2 mt-1.5 text-2xs text-text-muted">
                        <span className="flex items-center gap-1"><Braces size={9} className="text-blue-400" /> Objects: {schemaTypes.filter(t => t.kind === 'OBJECT').length}</span>
                        <span className="flex items-center gap-1"><FileJson size={9} className="text-green-400" /> Inputs: {schemaTypes.filter(t => t.kind === 'INPUT_OBJECT').length}</span>
                        <span className="flex items-center gap-1"><List size={9} className="text-yellow-400" /> Enums: {schemaTypes.filter(t => t.kind === 'ENUM').length}</span>
                        <span className="flex items-center gap-1"><Hash size={9} className="text-purple-400" /> Scalars: {schemaTypes.filter(t => t.kind === 'SCALAR').length}</span>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                      {filteredSchemaTypes.map(t => (
                        <div key={t.name} className="border border-border rounded-lg overflow-hidden">
                          <button
                            onClick={() => setExpandedType(expandedType === t.name ? null : t.name)}
                            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-surface-1 transition-colors text-left"
                          >
                            {expandedType === t.name ? <ChevronDown size={11} className="text-text-muted" /> : <ChevronRight size={11} className="text-text-muted" />}
                            <KindIcon kind={t.kind} />
                            <span className="text-xs font-medium text-text-primary">{t.name}</span>
                            <span className="text-2xs text-text-muted ml-auto">{t.kind}</span>
                            {t.fields && <span className="text-2xs text-text-muted">{t.fields.length} fields</span>}
                          </button>
                          {expandedType === t.name && (
                            <div className="border-t border-border bg-surface-0 p-2 space-y-1">
                              {t.fields?.map(f => (
                                <div key={f.name} className="flex items-start gap-2 px-2 py-1 hover:bg-surface-1 rounded text-xs">
                                  <span className="text-accent font-mono">{f.name}</span>
                                  {f.args.length > 0 && (
                                    <span className="text-text-muted font-mono">
                                      ({f.args.map((a, i) => (
                                        <span key={a.name}>{i > 0 && ', '}<span className="text-yellow-400">{a.name}</span>: <span className="text-purple-400">{resolveTypeName(a.type)}</span></span>
                                      ))})
                                    </span>
                                  )}
                                  <span className="text-text-muted ml-auto">→</span>
                                  <span className="text-green-400 font-mono">{resolveTypeName(f.type)}</span>
                                </div>
                              ))}
                              {t.enumValues?.map(v => (
                                <div key={v.name} className="px-2 py-0.5 text-xs font-mono text-yellow-400">{v.name}</div>
                              ))}
                              {t.inputFields?.map(f => (
                                <div key={f.name} className="flex items-center gap-2 px-2 py-0.5 text-xs">
                                  <span className="text-accent font-mono">{f.name}</span>
                                  <span className="text-text-muted">:</span>
                                  <span className="text-green-400 font-mono">{resolveTypeName(f.type)}</span>
                                </div>
                              ))}
                              {!t.fields?.length && !t.enumValues?.length && !t.inputFields?.length && (
                                <div className="px-2 py-1 text-2xs text-text-muted italic">No fields</div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* History Tab */}
            {rightTab === 'history' && (
              <div className="h-full flex flex-col">
                {history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-text-muted">
                    <Clock size={32} className="opacity-20" />
                    <p className="text-sm">No query history yet</p>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {history.map(h => (
                      <button
                        key={h.id}
                        onClick={() => { setQuery(h.query); setVariables(h.variables); setEndpoint(h.endpoint); setRightTab('response') }}
                        className="w-full text-left p-3 bg-surface-0 border border-border rounded-lg hover:border-accent/30 transition-colors"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            {h.status && (
                              <span className={cn('px-1.5 py-0.5 rounded text-2xs font-mono', (h.status < 300) ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400')}>
                                {h.status}
                              </span>
                            )}
                            {h.duration !== null && <span className="text-2xs text-text-muted font-mono">{h.duration}ms</span>}
                          </div>
                          <span className="text-2xs text-text-muted">{new Date(h.timestamp).toLocaleTimeString()}</span>
                        </div>
                        <pre className="text-2xs font-mono text-text-secondary truncate max-h-10 overflow-hidden">{h.query.slice(0, 120)}</pre>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
