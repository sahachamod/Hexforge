import React, { useState, useMemo, useCallback } from 'react'
import {
  Filter, Search, Code2, BarChart3, Download, Play, Save,
  Trash2, Plus, ChevronRight, X, Copy, Check, FileJson,
  FileText, Archive, ToggleLeft, ToggleRight, Bookmark,
  Zap, Shield, AlertTriangle, Globe, Clock, Hash,
  ArrowUpDown, Eye, Braces
} from 'lucide-react'
import { cn } from '../../lib/utils'

type TabMode = 'filter' | 'script'

interface HttpEntry {
  id: number
  method: string
  host: string
  path: string
  status: number
  length: number
  mime: string
  time: string
  headers: Record<string, string>
  hasBody: boolean
  hasParams: boolean
  hasCookie: boolean
}

interface SavedFilter {
  id: string
  name: string
  query: string
  description: string
  builtin?: boolean
}

interface ScriptTemplate {
  name: string
  description: string
  code: string
}

const SAMPLE_ENTRIES: HttpEntry[] = [
  { id: 1, method: 'GET', host: 'api.example.com', path: '/api/v1/users', status: 200, length: 4521, mime: 'json', time: '2026-12-11T10:23:01', headers: { 'Authorization': 'Bearer eyJ...', 'Content-Type': 'application/json' }, hasBody: false, hasParams: true, hasCookie: true },
  { id: 2, method: 'POST', host: 'api.example.com', path: '/api/v1/auth/login', status: 200, length: 892, mime: 'json', time: '2026-12-11T10:22:58', headers: { 'Content-Type': 'application/json' }, hasBody: true, hasParams: false, hasCookie: false },
  { id: 3, method: 'GET', host: 'cdn.example.com', path: '/static/js/app.bundle.js', status: 200, length: 245890, mime: 'javascript', time: '2026-12-11T10:22:55', headers: {}, hasBody: false, hasParams: false, hasCookie: true },
  { id: 4, method: 'POST', host: 'api.example.com', path: '/api/v1/users/42/update', status: 403, length: 234, mime: 'json', time: '2026-12-11T10:22:50', headers: { 'Authorization': 'Bearer eyJ...', 'Content-Type': 'application/json' }, hasBody: true, hasParams: false, hasCookie: true },
  { id: 5, method: 'GET', host: 'example.com', path: '/admin/dashboard', status: 302, length: 0, mime: 'html', time: '2026-12-11T10:22:45', headers: { 'Cookie': 'session=abc123' }, hasBody: false, hasParams: false, hasCookie: true },
  { id: 6, method: 'PUT', host: 'api.example.com', path: '/api/v1/settings', status: 500, length: 1823, mime: 'json', time: '2026-12-11T10:22:40', headers: { 'Authorization': 'Bearer eyJ...', 'Content-Type': 'application/json' }, hasBody: true, hasParams: false, hasCookie: true },
  { id: 7, method: 'DELETE', host: 'api.example.com', path: '/api/v1/users/99', status: 204, length: 0, mime: 'json', time: '2026-12-11T10:22:35', headers: { 'Authorization': 'Bearer eyJ...' }, hasBody: false, hasParams: false, hasCookie: true },
  { id: 8, method: 'GET', host: 'example.com', path: '/login', status: 200, length: 8923, mime: 'html', time: '2026-12-11T10:22:30', headers: {}, hasBody: false, hasParams: false, hasCookie: false },
  { id: 9, method: 'POST', host: 'example.com', path: '/login', status: 200, length: 456, mime: 'html', time: '2026-12-11T10:22:28', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, hasBody: true, hasParams: false, hasCookie: false },
  { id: 10, method: 'GET', host: 'api.example.com', path: '/api/v1/products?category=electronics&page=2', status: 200, length: 15234, mime: 'json', time: '2026-12-11T10:22:20', headers: { 'Authorization': 'Bearer eyJ...' }, hasBody: false, hasParams: true, hasCookie: true },
  { id: 11, method: 'OPTIONS', host: 'api.example.com', path: '/api/v1/upload', status: 204, length: 0, mime: 'json', time: '2026-12-11T10:22:15', headers: {}, hasBody: false, hasParams: false, hasCookie: false },
  { id: 12, method: 'POST', host: 'api.example.com', path: '/api/v1/upload', status: 201, length: 342, mime: 'json', time: '2026-12-11T10:22:10', headers: { 'Authorization': 'Bearer eyJ...', 'Content-Type': 'multipart/form-data' }, hasBody: true, hasParams: false, hasCookie: true },
  { id: 13, method: 'GET', host: 'example.com', path: '/api/graphql?query={users{id,name,email}}', status: 200, length: 6721, mime: 'json', time: '2026-12-11T10:22:05', headers: { 'Authorization': 'Bearer eyJ...' }, hasBody: false, hasParams: true, hasCookie: true },
  { id: 14, method: 'PATCH', host: 'api.example.com', path: '/api/v1/users/42/role', status: 401, length: 128, mime: 'json', time: '2026-12-11T10:22:00', headers: {}, hasBody: true, hasParams: false, hasCookie: false },
  { id: 15, method: 'GET', host: 'cdn.example.com', path: '/static/images/logo.svg', status: 200, length: 3421, mime: 'xml', time: '2026-12-11T10:21:55', headers: {}, hasBody: false, hasParams: false, hasCookie: false },
]

const BUILTIN_FILTERS: SavedFilter[] = [
  { id: 'api', name: 'API Calls', query: 'mime:json AND NOT path:contains(static)', description: 'JSON API traffic only', builtin: true },
  { id: 'auth', name: 'Auth Requests', query: 'header:Authorization OR path:contains(login) OR path:contains(auth)', description: 'Authentication-related traffic', builtin: true },
  { id: 'errors', name: 'Errors', query: 'status:>399', description: 'Client and server errors', builtin: true },
  { id: 'large', name: 'Large Responses', query: 'length:>10000', description: 'Responses over 10KB', builtin: true },
  { id: 'forms', name: 'Forms', query: 'method:POST AND mime:form', description: 'Form submissions', builtin: true },
  { id: 'admin', name: 'Admin Paths', query: 'path:contains(admin) OR path:contains(dashboard) OR path:contains(manage)', description: 'Administrative endpoints', builtin: true },
]

const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    name: 'Add Auth Header',
    description: 'Inject authorization header to all requests',
    code: `// Add Authorization header to every request
if (!request.headers['Authorization']) {
  request.headers['Authorization'] = 'Bearer YOUR_TOKEN_HERE';
}
return request;`
  },
  {
    name: 'Log Sensitive Data',
    description: 'Flag responses containing sensitive patterns',
    code: `// Flag responses with potential sensitive data
const patterns = [
  /password/i, /secret/i, /api[_-]?key/i,
  /token/i, /ssn/i, /credit.?card/i
];
const body = response.body || '';
const matches = patterns.filter(p => p.test(body));
if (matches.length > 0) {
  console.warn('[SENSITIVE]', request.url, matches.map(m => m.source));
}
return response;`
  },
  {
    name: 'Rewrite Host',
    description: 'Redirect traffic to a different host',
    code: `// Rewrite request host for environment switching
const hostMap = {
  'api.prod.com': 'api.staging.com',
  'cdn.prod.com': 'cdn.staging.com',
};
const url = new URL(request.url);
if (hostMap[url.host]) {
  url.host = hostMap[url.host];
  request.url = url.toString();
}
return request;`
  },
  {
    name: 'Strip Tracking Params',
    description: 'Remove analytics and tracking parameters',
    code: `// Strip tracking query parameters
const trackingParams = [
  'utm_source', 'utm_medium', 'utm_campaign',
  'fbclid', 'gclid', '_ga', 'ref'
];
const url = new URL(request.url);
trackingParams.forEach(p => url.searchParams.delete(p));
request.url = url.toString();
return request;`
  },
]

function evaluateFilter(query: string, entry: HttpEntry): boolean {
  if (!query.trim()) return true

  const tokens = tokenizeFilter(query)
  try {
    return evalTokens(tokens, entry)
  } catch {
    return true
  }
}

function tokenizeFilter(query: string): string[] {
  const tokens: string[] = []
  let current = ''
  let inQuotes = false
  let quoteChar = ''

  for (let i = 0; i < query.length; i++) {
    const ch = query[i]
    if (inQuotes) {
      if (ch === quoteChar) { inQuotes = false } else { current += ch }
      continue
    }
    if (ch === '"' || ch === "'") { inQuotes = true; quoteChar = ch; continue }
    if (ch === '(' || ch === ')') {
      if (current.trim()) tokens.push(current.trim())
      tokens.push(ch)
      current = ''
      continue
    }
    if (ch === ' ') {
      if (current.trim()) tokens.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (current.trim()) tokens.push(current.trim())
  return tokens
}

function evalTokens(tokens: string[], entry: HttpEntry): boolean {
  if (tokens.length === 0) return true

  let result = true
  let op = 'AND'

  let i = 0
  while (i < tokens.length) {
    const token = tokens[i]

    if (token === 'AND' || token === 'OR') {
      op = token; i++; continue
    }

    let negate = false
    let actualToken = token
    if (token === 'NOT') {
      negate = true; i++; actualToken = tokens[i] || ''
    }

    if (actualToken === '(') {
      let depth = 1
      let j = i + 1
      while (j < tokens.length && depth > 0) {
        if (tokens[j] === '(') depth++
        if (tokens[j] === ')') depth--
        j++
      }
      const inner = tokens.slice(i + 1, j - 1)
      let val = evalTokens(inner, entry)
      if (negate) val = !val
      result = op === 'AND' ? result && val : result || val
      i = j; continue
    }

    let val = matchCondition(actualToken, entry)
    if (negate) val = !val
    result = op === 'AND' ? result && val : result || val
    op = 'AND'
    i++
  }
  return result
}

function matchCondition(condition: string, entry: HttpEntry): boolean {
  const colonIdx = condition.indexOf(':')
  if (colonIdx === -1) {
    const lc = condition.toLowerCase()
    return entry.host.toLowerCase().includes(lc) ||
      entry.path.toLowerCase().includes(lc) ||
      entry.method.toLowerCase().includes(lc)
  }

  const field = condition.slice(0, colonIdx).toLowerCase()
  const value = condition.slice(colonIdx + 1)

  switch (field) {
    case 'status': {
      if (value.match(/^\d+$/)) return entry.status === parseInt(value)
      if (value.startsWith('>')) return entry.status > parseInt(value.slice(1))
      if (value.startsWith('<')) return entry.status < parseInt(value.slice(1))
      if (value.endsWith('xx')) {
        const base = parseInt(value[0]) * 100
        return entry.status >= base && entry.status < base + 100
      }
      return false
    }
    case 'method':
      return entry.method.toLowerCase() === value.toLowerCase()
    case 'host': {
      if (value.startsWith('*')) return entry.host.endsWith(value.slice(1))
      return entry.host.toLowerCase().includes(value.toLowerCase())
    }
    case 'path': {
      const containsMatch = value.match(/^contains\((.+)\)$/)
      if (containsMatch) return entry.path.toLowerCase().includes(containsMatch[1].toLowerCase())
      return entry.path.toLowerCase().includes(value.toLowerCase())
    }
    case 'header': {
      const hdrColonIdx = value.indexOf(':')
      if (hdrColonIdx > 0) {
        const hName = value.slice(0, hdrColonIdx)
        const hVal = value.slice(hdrColonIdx + 1)
        return Object.entries(entry.headers).some(
          ([k, v]) => k.toLowerCase() === hName.toLowerCase() && v.toLowerCase().includes(hVal.toLowerCase())
        )
      }
      return Object.keys(entry.headers).some(k => k.toLowerCase().includes(value.toLowerCase()))
    }
    case 'body': {
      const bodyContains = value.match(/^contains\((.+)\)$/)
      if (bodyContains) return entry.hasBody
      const bodyRegex = value.match(/^regex\((.+)\)$/)
      if (bodyRegex) return entry.hasBody
      return entry.hasBody
    }
    case 'length': {
      if (value.startsWith('>')) return entry.length > parseInt(value.slice(1))
      if (value.startsWith('<')) return entry.length < parseInt(value.slice(1))
      return entry.length === parseInt(value)
    }
    case 'mime':
      return entry.mime.toLowerCase().includes(value.toLowerCase())
    case 'has': {
      if (value === 'cookie') return entry.hasCookie
      if (value === 'params') return entry.hasParams
      if (value === 'body') return entry.hasBody
      return false
    }
    case 'time': {
      if (value === 'today') {
        const today = new Date().toISOString().slice(0, 10)
        return entry.time.startsWith(today)
      }
      if (value.startsWith('>')) return entry.time > value.slice(1)
      if (value.startsWith('<')) return entry.time < value.slice(1)
      return entry.time.includes(value)
    }
    default:
      return false
  }
}

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-green-500/15 text-green-400 border-green-500/20',
  POST: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
  PUT: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20',
  PATCH: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
  DELETE: 'bg-red-500/15 text-red-400 border-red-500/20',
  OPTIONS: 'bg-gray-500/15 text-gray-400 border-gray-500/20',
  HEAD: 'bg-gray-500/15 text-gray-400 border-gray-500/20',
}

function statusColor(s: number): string {
  if (s >= 500) return 'text-red-400'
  if (s >= 400) return 'text-orange-400'
  if (s >= 300) return 'text-yellow-400'
  if (s >= 200) return 'text-green-400'
  return 'text-text-muted'
}

function formatBytes(b: number): string {
  if (b === 0) return '0 B'
  if (b < 1024) return b + ' B'
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB'
  return (b / (1024 * 1024)).toFixed(1) + ' MB'
}

function formatTime(t: string): string {
  return t.slice(11, 19)
}

const FILTER_SYNTAX_HELP = [
  { syntax: 'status:200', desc: 'Exact status' },
  { syntax: 'status:>400', desc: 'Status greater than' },
  { syntax: 'status:4xx', desc: 'Status range' },
  { syntax: 'method:GET', desc: 'HTTP method' },
  { syntax: 'host:api.example.com', desc: 'Hostname match' },
  { syntax: 'path:contains(/api)', desc: 'Path contains' },
  { syntax: 'header:Authorization', desc: 'Has header' },
  { syntax: 'length:>1000', desc: 'Response size' },
  { syntax: 'mime:json', desc: 'Content type' },
  { syntax: 'has:cookie', desc: 'Has cookies' },
  { syntax: 'AND / OR / NOT', desc: 'Boolean logic' },
]

export function FilterScript() {
  const [mode, setMode] = useState<TabMode>('filter')
  const [query, setQuery] = useState('')
  const [showSyntax, setShowSyntax] = useState(false)
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>(BUILTIN_FILTERS)
  const [selectedEntry, setSelectedEntry] = useState<HttpEntry | null>(null)
  const [scriptCode, setScriptCode] = useState(SCRIPT_TEMPLATES[0].code)
  const [scriptActive, setScriptActive] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [copied, setCopied] = useState(false)
  const [sortField, setSortField] = useState<keyof HttpEntry>('id')
  const [sortAsc, setSortAsc] = useState(false)

  const filteredEntries = useMemo(() => {
    const filtered = SAMPLE_ENTRIES.filter(e => evaluateFilter(query, e))
    return [...filtered].sort((a, b) => {
      const av = a[sortField]
      const bv = b[sortField]
      if (typeof av === 'number' && typeof bv === 'number') return sortAsc ? av - bv : bv - av
      return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av))
    })
  }, [query, sortField, sortAsc])

  const stats = useMemo(() => {
    const byStatus: Record<string, number> = {}
    const byMime: Record<string, number> = {}
    const byHost: Record<string, number> = {}
    for (const e of filteredEntries) {
      const sc = `${Math.floor(e.status / 100)}xx`
      byStatus[sc] = (byStatus[sc] || 0) + 1
      byMime[e.mime] = (byMime[e.mime] || 0) + 1
      byHost[e.host] = (byHost[e.host] || 0) + 1
    }
    return { total: filteredEntries.length, byStatus, byMime, byHost }
  }, [filteredEntries])

  const handleSort = useCallback((field: keyof HttpEntry) => {
    if (sortField === field) { setSortAsc(!sortAsc) } else { setSortField(field); setSortAsc(true) }
  }, [sortField, sortAsc])

  const applyFilter = useCallback((q: string) => { setQuery(q) }, [])

  const saveFilter = useCallback(() => {
    if (!saveName.trim() || !query.trim()) return
    setSavedFilters(prev => [...prev, { id: `custom-${Date.now()}`, name: saveName, query, description: 'Custom filter' }])
    setSaveName('')
    setShowSaveDialog(false)
  }, [saveName, query])

  const deleteFilter = useCallback((id: string) => {
    setSavedFilters(prev => prev.filter(f => f.id !== id))
  }, [])

  const exportResults = useCallback((format: 'csv' | 'json' | 'har') => {
    let content = ''
    let filename = ''
    if (format === 'csv') {
      content = 'ID,Method,Host,Path,Status,Length,MIME,Time\n'
      content += filteredEntries.map(e => `${e.id},${e.method},${e.host},${e.path},${e.status},${e.length},${e.mime},${e.time}`).join('\n')
      filename = 'filtered_traffic.csv'
    } else if (format === 'json') {
      content = JSON.stringify(filteredEntries, null, 2)
      filename = 'filtered_traffic.json'
    } else {
      const harEntries = filteredEntries.map(e => ({
        startedDateTime: e.time,
        request: { method: e.method, url: `https://${e.host}${e.path}`, headers: Object.entries(e.headers).map(([n, v]) => ({ name: n, value: v })) },
        response: { status: e.status, content: { size: e.length, mimeType: e.mime } }
      }))
      content = JSON.stringify({ log: { version: '1.2', entries: harEntries } }, null, 2)
      filename = 'filtered_traffic.har'
    }
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }, [filteredEntries])

  const copyQuery = useCallback(() => {
    navigator.clipboard.writeText(query)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [query])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4 py-3">
        <div className="flex items-center gap-3">
          {/* Mode Tabs */}
          <div className="flex bg-surface-0 border border-border rounded-lg p-0.5">
            <button
              onClick={() => setMode('filter')}
              className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
                mode === 'filter' ? 'bg-accent/15 text-accent' : 'text-text-muted hover:text-text-secondary'
              )}
            >
              <Filter size={13} /> Filter
            </button>
            <button
              onClick={() => setMode('script')}
              className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all',
                mode === 'script' ? 'bg-accent/15 text-accent' : 'text-text-muted hover:text-text-secondary'
              )}
            >
              <Code2 size={13} /> Script
            </button>
          </div>

          {/* Filter Input */}
          {mode === 'filter' && (
            <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg overflow-hidden focus-within:border-accent transition-colors">
              <span className="pl-3 text-text-muted"><Search size={14} /></span>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='Filter: status:200 AND method:GET AND host:api.example.com   (click ? for syntax)'
                className="flex-1 px-3 py-2.5 bg-transparent text-sm text-text-primary placeholder-text-muted focus:outline-none font-mono"
              />
              {query && (
                <button onClick={() => setQuery('')} className="px-2 text-text-muted hover:text-text-secondary">
                  <X size={14} />
                </button>
              )}
              <button onClick={copyQuery} className="px-2 text-text-muted hover:text-text-secondary" title="Copy query">
                {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
              </button>
              <button onClick={() => setShowSyntax(!showSyntax)} className={cn('px-3 py-2.5 text-xs font-bold border-l border-border transition-colors', showSyntax ? 'text-accent bg-accent/5' : 'text-text-muted hover:text-text-secondary')}>
                ?
              </button>
            </div>
          )}

          {mode === 'script' && (
            <div className="flex-1 flex items-center gap-2">
              <span className="text-xs text-text-muted">Transform Script</span>
              <button
                onClick={() => setScriptActive(!scriptActive)}
                className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all',
                  scriptActive ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-surface-2 text-text-muted border-border'
                )}
              >
                {scriptActive ? <><ToggleRight size={14} /> Active</> : <><ToggleLeft size={14} /> Inactive</>}
              </button>
            </div>
          )}

          {/* Stats + Export */}
          <div className="flex items-center gap-2 text-2xs text-text-muted">
            <span className="bg-surface-2 px-2 py-1 rounded-md">
              <span className="text-text-primary font-semibold">{filteredEntries.length}</span> / {SAMPLE_ENTRIES.length}
            </span>
            <div className="relative group">
              <button className="flex items-center gap-1 px-2 py-1 bg-surface-2 rounded-md hover:text-text-secondary transition-colors">
                <Download size={11} /> Export
              </button>
              <div className="hidden group-hover:block absolute right-0 top-full mt-1 bg-surface-1 border border-border rounded-lg shadow-xl z-50 py-1 min-w-[120px]">
                <button onClick={() => exportResults('csv')} className="w-full text-left px-3 py-1.5 text-xs hover:bg-surface-2 flex items-center gap-2 text-text-secondary">
                  <FileText size={12} /> CSV
                </button>
                <button onClick={() => exportResults('json')} className="w-full text-left px-3 py-1.5 text-xs hover:bg-surface-2 flex items-center gap-2 text-text-secondary">
                  <FileJson size={12} /> JSON
                </button>
                <button onClick={() => exportResults('har')} className="w-full text-left px-3 py-1.5 text-xs hover:bg-surface-2 flex items-center gap-2 text-text-secondary">
                  <Archive size={12} /> HAR
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Syntax Help */}
        {showSyntax && mode === 'filter' && (
          <div className="mt-3 bg-surface-0 border border-border rounded-lg p-3">
            <div className="grid grid-cols-4 gap-2">
              {FILTER_SYNTAX_HELP.map(h => (
                <button
                  key={h.syntax}
                  onClick={() => setQuery(prev => prev ? prev + ' AND ' + h.syntax : h.syntax)}
                  className="text-left px-2 py-1.5 rounded-md hover:bg-surface-2 transition-colors"
                >
                  <code className="text-2xs text-accent font-mono">{h.syntax}</code>
                  <div className="text-[9px] text-text-muted">{h.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <div className="w-56 flex-shrink-0 border-r border-border bg-surface-1 flex flex-col overflow-hidden">
          {mode === 'filter' ? (
            <>
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5"><Bookmark size={12} /> Saved Filters</span>
                <button onClick={() => setShowSaveDialog(true)} className="text-text-muted hover:text-accent" title="Save current filter"><Plus size={14} /></button>
              </div>
              {showSaveDialog && (
                <div className="px-3 py-2 border-b border-border bg-surface-0">
                  <input
                    type="text"
                    value={saveName}
                    onChange={e => setSaveName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveFilter() }}
                    placeholder="Filter name..."
                    className="w-full px-2 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-primary focus:outline-none focus:border-accent mb-2"
                    autoFocus
                  />
                  <div className="flex gap-1">
                    <button onClick={saveFilter} className="flex-1 px-2 py-1 bg-accent/15 text-accent rounded text-2xs font-medium hover:bg-accent/25">Save</button>
                    <button onClick={() => setShowSaveDialog(false)} className="flex-1 px-2 py-1 bg-surface-2 text-text-muted rounded text-2xs hover:text-text-secondary">Cancel</button>
                  </div>
                </div>
              )}
              <div className="flex-1 overflow-y-auto py-1">
                {savedFilters.map(f => (
                  <div
                    key={f.id}
                    className={cn('group flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-surface-2 transition-colors',
                      query === f.query && 'bg-accent/5'
                    )}
                    onClick={() => applyFilter(f.query)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {f.builtin ? <Zap size={10} className="text-accent flex-shrink-0" /> : <Filter size={10} className="text-text-muted flex-shrink-0" />}
                        <span className="text-xs font-medium text-text-primary truncate">{f.name}</span>
                      </div>
                      <div className="text-[9px] text-text-muted truncate mt-0.5 ml-4">{f.query}</div>
                    </div>
                    {!f.builtin && (
                      <button
                        onClick={e => { e.stopPropagation(); deleteFilter(f.id) }}
                        className="hidden group-hover:block text-text-muted hover:text-red-400 flex-shrink-0"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Filter Stats */}
              <div className="flex-shrink-0 border-t border-border px-3 py-2">
                <div className="text-2xs font-semibold text-text-primary mb-2 flex items-center gap-1"><BarChart3 size={11} /> Stats</div>
                <div className="space-y-1.5">
                  <div className="text-[10px] text-text-muted">Status Codes</div>
                  <div className="flex gap-1 flex-wrap">
                    {Object.entries(stats.byStatus).map(([k, v]) => (
                      <span key={k} className={cn('px-1.5 py-0.5 rounded text-[9px] font-mono font-medium border',
                        k === '2xx' ? 'bg-green-500/10 text-green-400 border-green-500/15' :
                        k === '3xx' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/15' :
                        k === '4xx' ? 'bg-orange-500/10 text-orange-400 border-orange-500/15' :
                        'bg-red-500/10 text-red-400 border-red-500/15'
                      )}>{k}: {v}</span>
                    ))}
                  </div>
                  <div className="text-[10px] text-text-muted mt-1">Content Types</div>
                  <div className="flex gap-1 flex-wrap">
                    {Object.entries(stats.byMime).map(([k, v]) => (
                      <span key={k} className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-surface-2 text-text-muted border border-border">{k}: {v}</span>
                    ))}
                  </div>
                  <div className="text-[10px] text-text-muted mt-1">Hosts</div>
                  <div className="space-y-0.5">
                    {Object.entries(stats.byHost).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between text-[9px]">
                        <span className="text-text-secondary truncate mr-1">{k}</span>
                        <span className="text-text-muted flex-shrink-0">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="px-3 py-2 border-b border-border">
                <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5"><Braces size={12} /> Script Library</span>
              </div>
              <div className="flex-1 overflow-y-auto py-1">
                {SCRIPT_TEMPLATES.map(t => (
                  <button
                    key={t.name}
                    onClick={() => setScriptCode(t.code)}
                    className="w-full text-left px-3 py-2.5 hover:bg-surface-2 transition-colors border-b border-border/50"
                  >
                    <div className="flex items-center gap-1.5">
                      <Code2 size={10} className="text-accent flex-shrink-0" />
                      <span className="text-xs font-medium text-text-primary">{t.name}</span>
                    </div>
                    <div className="text-[9px] text-text-muted mt-0.5 ml-4">{t.description}</div>
                  </button>
                ))}
              </div>
              <div className="flex-shrink-0 border-t border-border px-3 py-3">
                <div className="text-[10px] text-text-muted mb-2">Available Variables:</div>
                <div className="space-y-0.5 font-mono text-[9px]">
                  <div className="text-accent">request.url</div>
                  <div className="text-accent">request.headers</div>
                  <div className="text-accent">request.body</div>
                  <div className="text-accent">response.status</div>
                  <div className="text-accent">response.body</div>
                  <div className="text-accent">response.headers</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {mode === 'filter' ? (
            <>
              {/* Table Header */}
              <div className="flex-shrink-0 flex items-center bg-surface-1 border-b border-border text-2xs font-semibold text-text-muted">
                <button onClick={() => handleSort('id')} className="w-12 px-2 py-2 text-center hover:text-text-secondary flex items-center justify-center gap-0.5">
                  <Hash size={10} /> {sortField === 'id' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('method')} className="w-20 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Method {sortField === 'method' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('host')} className="w-44 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Host {sortField === 'host' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('path')} className="flex-1 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5 text-left">
                  Path {sortField === 'path' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('status')} className="w-16 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Status {sortField === 'status' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('length')} className="w-20 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Size {sortField === 'length' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('mime')} className="w-20 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Type {sortField === 'mime' && <ArrowUpDown size={8} />}
                </button>
                <button onClick={() => handleSort('time')} className="w-20 px-2 py-2 hover:text-text-secondary flex items-center gap-0.5">
                  Time {sortField === 'time' && <ArrowUpDown size={8} />}
                </button>
              </div>

              {/* Table Body */}
              <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
                {filteredEntries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-text-muted">
                    <Filter size={28} className="opacity-30" />
                    <span className="text-sm">No entries match the current filter</span>
                    <button onClick={() => setQuery('')} className="text-xs text-accent hover:underline">Clear filter</button>
                  </div>
                ) : (
                  filteredEntries.map(e => (
                    <div
                      key={e.id}
                      onClick={() => setSelectedEntry(selectedEntry?.id === e.id ? null : e)}
                      className={cn(
                        'flex items-center border-b border-border/40 hover:bg-surface-1 cursor-pointer transition-colors text-xs',
                        selectedEntry?.id === e.id && 'bg-accent/5 border-accent/20'
                      )}
                    >
                      <div className="w-12 px-2 py-2 text-center text-text-muted font-mono text-2xs">{e.id}</div>
                      <div className="w-20 px-2 py-2">
                        <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold border', METHOD_COLORS[e.method] || METHOD_COLORS.GET)}>
                          {e.method}
                        </span>
                      </div>
                      <div className="w-44 px-2 py-2 text-text-secondary truncate font-mono text-2xs">{e.host}</div>
                      <div className="flex-1 px-2 py-2 text-text-secondary truncate font-mono text-2xs">{e.path}</div>
                      <div className={cn('w-16 px-2 py-2 font-mono font-semibold text-2xs', statusColor(e.status))}>{e.status}</div>
                      <div className="w-20 px-2 py-2 text-text-muted text-2xs">{formatBytes(e.length)}</div>
                      <div className="w-20 px-2 py-2 text-text-muted text-2xs">{e.mime}</div>
                      <div className="w-20 px-2 py-2 text-text-muted text-2xs font-mono">{formatTime(e.time)}</div>
                    </div>
                  ))
                )}
              </div>

              {/* Detail Panel */}
              {selectedEntry && (
                <div className="flex-shrink-0 border-t border-border bg-surface-1 p-4 max-h-48 overflow-y-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                      <Eye size={12} /> Request #{selectedEntry.id} Details
                    </span>
                    <button onClick={() => setSelectedEntry(null)} className="text-text-muted hover:text-text-secondary"><X size={14} /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-2xs text-text-muted mb-1">Request</div>
                      <pre className="text-2xs font-mono text-text-secondary bg-surface-0 p-2 rounded border border-border">
{`${selectedEntry.method} ${selectedEntry.path} HTTP/1.1
Host: ${selectedEntry.host}
${Object.entries(selectedEntry.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}`}
                      </pre>
                    </div>
                    <div>
                      <div className="text-2xs text-text-muted mb-1">Info</div>
                      <div className="space-y-1 text-2xs">
                        <div className="flex justify-between"><span className="text-text-muted">Status:</span><span className={statusColor(selectedEntry.status)}>{selectedEntry.status}</span></div>
                        <div className="flex justify-between"><span className="text-text-muted">Size:</span><span className="text-text-secondary">{formatBytes(selectedEntry.length)}</span></div>
                        <div className="flex justify-between"><span className="text-text-muted">MIME:</span><span className="text-text-secondary">{selectedEntry.mime}</span></div>
                        <div className="flex justify-between"><span className="text-text-muted">Time:</span><span className="text-text-secondary">{selectedEntry.time}</span></div>
                        <div className="flex justify-between"><span className="text-text-muted">Cookies:</span><span className={selectedEntry.hasCookie ? 'text-green-400' : 'text-text-muted'}>{selectedEntry.hasCookie ? 'Yes' : 'No'}</span></div>
                        <div className="flex justify-between"><span className="text-text-muted">Params:</span><span className={selectedEntry.hasParams ? 'text-green-400' : 'text-text-muted'}>{selectedEntry.hasParams ? 'Yes' : 'No'}</span></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Script Editor */
            <div className="flex-1 flex flex-col p-4 overflow-hidden">
              <textarea
                value={scriptCode}
                onChange={e => setScriptCode(e.target.value)}
                className="flex-1 w-full bg-surface-0 border border-border rounded-lg p-4 text-xs font-mono text-text-primary focus:outline-none focus:border-accent resize-none leading-6"
                spellCheck={false}
                style={{ minHeight: 0, tabSize: 2 }}
              />
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-2 text-2xs text-text-muted">
                  <span className={cn('w-2 h-2 rounded-full', scriptActive ? 'bg-green-400' : 'bg-gray-500')} />
                  {scriptActive ? 'Script is processing traffic' : 'Script is not active'}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setScriptActive(!scriptActive)}
                    className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                      scriptActive ? 'bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20' : 'bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-green-500/20'
                    )}
                  >
                    {scriptActive ? <><X size={12} /> Stop</> : <><Play size={12} /> Apply</>}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
