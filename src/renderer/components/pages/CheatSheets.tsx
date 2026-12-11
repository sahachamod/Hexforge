import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import {
  Search, Copy, Check, ChevronRight, ChevronDown, Filter,
  Code, Database, Terminal, Globe, FileCode, Braces, Key,
  FolderOpen, Zap, Shield, Play, Square, Loader2, ArrowRight,
  AlertTriangle, ExternalLink
} from 'lucide-react'
import { cn } from '../../lib/utils'
import {
  ALL_CHEATSHEETS, CATEGORIES, TOTAL_PAYLOADS, ENCODERS,
  PAYLOAD_SOURCES, searchCheatSheets,
  type CheatEntry, type CheatCategory
} from '../../data/cheatsheets'

declare const window: Window & { omega: any }

const ICONS: Record<string, React.ReactNode> = {
  code: <Code className="w-4 h-4" />,
  database: <Database className="w-4 h-4" />,
  terminal: <Terminal className="w-4 h-4" />,
  'terminal-square': <Terminal className="w-4 h-4" />,
  globe: <Globe className="w-4 h-4" />,
  'file-code': <FileCode className="w-4 h-4" />,
  braces: <Braces className="w-4 h-4" />,
  key: <Key className="w-4 h-4" />,
  'folder-open': <FolderOpen className="w-4 h-4" />,
  shield: <Shield className="w-4 h-4" />,
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'bg-red-500/20 text-red-400 border-red-500/30',
  high: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  low: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  info: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
}

interface XSStrikeResult {
  url: string
  parameter: string
  payload: string
  status: 'reflected' | 'filtered' | 'blocked' | 'error'
  reflection?: string
  confidence: number
  waf?: string
}

export function CheatSheets() {
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null)
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [displayLimit, setDisplayLimit] = useState(100)
  const [selectedEncoder, setSelectedEncoder] = useState<string>('')
  const [encoderInput, setEncoderInput] = useState('')
  const [encoderOutput, setEncoderOutput] = useState('')
  const [activeTab, setActiveTab] = useState<'payloads' | 'encoder' | 'xsstrike'>('payloads')

  // XSStrike state
  const [xssTargetUrl, setXssTargetUrl] = useState('')
  const [xssParameter, setXssParameter] = useState('')
  const [xssMethod, setXssMethod] = useState<'GET' | 'POST'>('GET')
  const [xssEncoding, setXssEncoding] = useState('none')
  const [xssDelay, setXssDelay] = useState(100)
  const [xssScanning, setXssScanning] = useState(false)
  const [xssResults, setXssResults] = useState<XSStrikeResult[]>([])
  const [xssProgress, setXssProgress] = useState({ current: 0, total: 0 })
  const [xssPayloadSource, setXssPayloadSource] = useState<'category' | 'custom'>('category')
  const [xssCustomPayloads, setXssCustomPayloads] = useState('')
  const [xssSelectedCategory, setXssSelectedCategory] = useState('XSS')
  const [xssWaf, setXssWaf] = useState<string | null>(null)
  const resultsEndRef = useRef<HTMLDivElement>(null)

  const filteredEntries = useMemo(() => {
    return searchCheatSheets(query, selectedCategory || undefined, selectedSubcategory || undefined, displayLimit)
  }, [query, selectedCategory, selectedSubcategory, displayLimit])

  const totalFiltered = useMemo(() => {
    let results = ALL_CHEATSHEETS
    if (selectedCategory) results = results.filter(e => e.category === selectedCategory)
    if (selectedSubcategory) results = results.filter(e => e.subcategory === selectedSubcategory)
    if (query) {
      const q = query.toLowerCase()
      results = results.filter(e =>
        e.payload.toLowerCase().includes(q) ||
        e.subcategory.toLowerCase().includes(q) ||
        e.tags.some(t => t.includes(q))
      )
    }
    return results.length
  }, [query, selectedCategory, selectedSubcategory])

  const copyPayload = useCallback((entry: CheatEntry) => {
    let text = entry.payload
    if (selectedEncoder && ENCODERS[selectedEncoder]) {
      text = ENCODERS[selectedEncoder](text)
    }
    navigator.clipboard.writeText(text)
    setCopiedId(entry.id)
    setTimeout(() => setCopiedId(null), 1500)
  }, [selectedEncoder])

  const toggleCategory = (name: string) => {
    const next = new Set(expandedCategories)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setExpandedCategories(next)
  }

  const selectCategory = (name: string) => {
    setSelectedCategory(name === selectedCategory ? null : name)
    setSelectedSubcategory(null)
    setDisplayLimit(100)
  }

  // Encoder tab
  useEffect(() => {
    if (selectedEncoder && ENCODERS[selectedEncoder] && encoderInput) {
      try {
        setEncoderOutput(ENCODERS[selectedEncoder](encoderInput))
      } catch {
        setEncoderOutput('[encoding error]')
      }
    } else {
      setEncoderOutput('')
    }
  }, [selectedEncoder, encoderInput])

  // XSStrike progress listener
  useEffect(() => {
    const cleanup = window.omega.on('xsstrike:progress', (data: any) => {
      setXssProgress({ current: data.current, total: data.total })
      setXssResults(prev => [...prev, data.result])
    })
    return cleanup
  }, [])

  const startXSStrikeScan = async () => {
    if (!xssTargetUrl || !xssParameter) return
    setXssScanning(true)
    setXssResults([])
    setXssProgress({ current: 0, total: 0 })

    let payloads: string[]
    if (xssPayloadSource === 'custom') {
      payloads = xssCustomPayloads.split('\n').filter(l => l.trim())
    } else {
      payloads = ALL_CHEATSHEETS
        .filter(e => e.category === xssSelectedCategory)
        .slice(0, 500)
        .map(e => e.payload)
    }

    if (payloads.length === 0) {
      setXssScanning(false)
      return
    }

    try {
      const wafResult = await window.omega.xsstrike.detectWaf(xssTargetUrl)
      if (wafResult?.waf) setXssWaf(wafResult.waf)

      await window.omega.xsstrike.scan({
        targetUrl: xssTargetUrl,
        payloads,
        method: xssMethod,
        parameter: xssParameter,
        delay: xssDelay,
        timeout: 10000,
        encode: xssEncoding,
      })
    } catch (err) {
      console.error('XSStrike scan error:', err)
    } finally {
      setXssScanning(false)
    }
  }

  const cancelXSStrikeScan = async () => {
    await window.omega.xsstrike.cancel()
    setXssScanning(false)
  }

  return (
    <div className="flex h-full bg-[var(--bg-primary)]">
      {/* Sidebar - Categories */}
      <div className="w-64 border-r border-[var(--border-primary)] flex flex-col">
        <div className="p-3 border-b border-[var(--border-primary)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-1">
            Payload Database
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {TOTAL_PAYLOADS.toLocaleString()} payloads from GitHub
          </p>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-primary)]">
          {(['payloads', 'encoder', 'xsstrike'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex-1 py-2 text-xs font-medium transition-colors',
                activeTab === tab
                  ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {tab === 'payloads' ? 'Payloads' : tab === 'encoder' ? 'Encoder' : 'XSStrike'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {activeTab === 'payloads' && (
            <>
              {/* All button */}
              <button
                onClick={() => { setSelectedCategory(null); setSelectedSubcategory(null); setDisplayLimit(100) }}
                className={cn(
                  'w-full px-3 py-2 text-left text-sm transition-colors',
                  !selectedCategory ? 'bg-[var(--accent)]/10 text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                )}
              >
                All Payloads ({TOTAL_PAYLOADS.toLocaleString()})
              </button>

              {CATEGORIES.map(cat => (
                <div key={cat.name}>
                  <button
                    onClick={() => { selectCategory(cat.name); toggleCategory(cat.name) }}
                    className={cn(
                      'w-full px-3 py-2 flex items-center gap-2 text-sm transition-colors',
                      selectedCategory === cat.name ? 'bg-[var(--accent)]/10 text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                    )}
                  >
                    {ICONS[cat.icon] || <Code className="w-4 h-4" />}
                    <span className="flex-1 text-left truncate">{cat.name}</span>
                    <span className="text-xs opacity-60">{cat.count}</span>
                    {expandedCategories.has(cat.name) ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {expandedCategories.has(cat.name) && (
                    <div className="ml-6">
                      {cat.subcategories.map(sub => (
                        <button
                          key={sub}
                          onClick={() => { setSelectedCategory(cat.name); setSelectedSubcategory(sub === selectedSubcategory ? null : sub); setDisplayLimit(100) }}
                          className={cn(
                            'w-full px-2 py-1.5 text-left text-xs transition-colors',
                            selectedSubcategory === sub ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'
                          )}
                        >
                          {sub}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}

          {activeTab === 'encoder' && (
            <div className="p-3 space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Encode payloads using XSStrike encoders for WAF/filter bypass
              </p>
              <select
                value={selectedEncoder}
                onChange={e => setSelectedEncoder(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
              >
                <option value="">Select encoder...</option>
                {Object.keys(ENCODERS).map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <textarea
                value={encoderInput}
                onChange={e => setEncoderInput(e.target.value)}
                placeholder="Enter payload to encode..."
                className="w-full h-24 px-2 py-1.5 text-xs font-mono bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)] resize-none"
              />
              {encoderOutput && (
                <div className="relative">
                  <textarea
                    readOnly
                    value={encoderOutput}
                    className="w-full h-24 px-2 py-1.5 text-xs font-mono bg-[var(--bg-tertiary)] border border-[var(--border-primary)] rounded text-green-400 resize-none"
                  />
                  <button
                    onClick={() => navigator.clipboard.writeText(encoderOutput)}
                    className="absolute top-1 right-1 p-1 rounded bg-[var(--bg-secondary)] hover:bg-[var(--bg-primary)]"
                  >
                    <Copy className="w-3 h-3 text-[var(--text-secondary)]" />
                  </button>
                </div>
              )}
              <p className="text-[10px] text-[var(--text-tertiary)]">
                Tip: Select an encoder here, then copy payloads from the list — they will be auto-encoded
              </p>
            </div>
          )}

          {activeTab === 'xsstrike' && (
            <div className="p-3 space-y-3">
              <div className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <Zap className="w-3 h-3 text-yellow-400" />
                <span className="font-semibold">XSStrike Scanner</span>
              </div>
              <p className="text-[10px] text-[var(--text-tertiary)]">
                Fuzzes parameters with XSS payloads and checks for reflections (ported from s0md3v/XSStrike)
              </p>

              <div className="space-y-2">
                <input
                  value={xssTargetUrl}
                  onChange={e => setXssTargetUrl(e.target.value)}
                  placeholder="Target URL"
                  className="w-full px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                />
                <input
                  value={xssParameter}
                  onChange={e => setXssParameter(e.target.value)}
                  placeholder="Parameter name (e.g. q, search, id)"
                  className="w-full px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                />
                <div className="flex gap-2">
                  <select
                    value={xssMethod}
                    onChange={e => setXssMethod(e.target.value as 'GET' | 'POST')}
                    className="flex-1 px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>
                  <select
                    value={xssEncoding}
                    onChange={e => setXssEncoding(e.target.value)}
                    className="flex-1 px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                  >
                    <option value="none">No Encoding</option>
                    <option value="url">URL Encode</option>
                    <option value="double-url">Double URL</option>
                    <option value="html">HTML Entities</option>
                    <option value="unicode">Unicode</option>
                  </select>
                </div>
                <div className="flex gap-2 items-center">
                  <label className="text-xs text-[var(--text-secondary)]">Delay (ms):</label>
                  <input
                    type="number"
                    value={xssDelay}
                    onChange={e => setXssDelay(Number(e.target.value))}
                    className="w-20 px-2 py-1 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-secondary)]">Payload Source:</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setXssPayloadSource('category')}
                      className={cn('px-2 py-1 text-xs rounded', xssPayloadSource === 'category' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]')}
                    >
                      Category
                    </button>
                    <button
                      onClick={() => setXssPayloadSource('custom')}
                      className={cn('px-2 py-1 text-xs rounded', xssPayloadSource === 'custom' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]')}
                    >
                      Custom
                    </button>
                  </div>
                </div>

                {xssPayloadSource === 'category' ? (
                  <select
                    value={xssSelectedCategory}
                    onChange={e => setXssSelectedCategory(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c.name} value={c.name}>{c.name} ({c.count} payloads, max 500)</option>
                    ))}
                  </select>
                ) : (
                  <textarea
                    value={xssCustomPayloads}
                    onChange={e => setXssCustomPayloads(e.target.value)}
                    placeholder="One payload per line..."
                    className="w-full h-20 px-2 py-1.5 text-xs font-mono bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)] resize-none"
                  />
                )}

                {xssScanning ? (
                  <button
                    onClick={cancelXSStrikeScan}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-xs rounded"
                  >
                    <Square className="w-3 h-3" /> Stop Scan ({xssProgress.current}/{xssProgress.total})
                  </button>
                ) : (
                  <button
                    onClick={startXSStrikeScan}
                    disabled={!xssTargetUrl || !xssParameter}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[var(--accent)] hover:opacity-90 text-white text-xs rounded disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" /> Start XSS Scan
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sources */}
        <div className="p-3 border-t border-[var(--border-primary)]">
          <p className="text-[10px] text-[var(--text-tertiary)] mb-1">Sources:</p>
          {Object.entries(PAYLOAD_SOURCES).map(([name]) => (
            <p key={name} className="text-[10px] text-[var(--text-tertiary)]">• {name}</p>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {activeTab === 'xsstrike' && xssResults.length > 0 ? (
          /* XSStrike Results */
          <div className="flex-1 flex flex-col">
            <div className="p-3 border-b border-[var(--border-primary)] flex items-center gap-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">XSStrike Results</h3>
              {xssWaf && (
                <span className="px-2 py-0.5 text-xs bg-red-500/20 text-red-400 rounded border border-red-500/30">
                  WAF Detected: {xssWaf}
                </span>
              )}
              <span className="text-xs text-[var(--text-secondary)]">
                {xssResults.filter(r => r.status === 'reflected').length} reflected / {xssResults.length} tested
              </span>
              {xssScanning && <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {xssResults.map((result, i) => (
                <div
                  key={i}
                  className={cn(
                    'px-3 py-2 rounded text-xs font-mono border',
                    result.status === 'reflected' ? 'bg-green-500/10 border-green-500/30' :
                    result.status === 'blocked' ? 'bg-red-500/10 border-red-500/30' :
                    result.status === 'error' ? 'bg-gray-500/10 border-gray-500/30' :
                    'bg-yellow-500/10 border-yellow-500/30'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                      result.status === 'reflected' ? 'bg-green-500 text-white' :
                      result.status === 'blocked' ? 'bg-red-500 text-white' :
                      result.status === 'error' ? 'bg-gray-500 text-white' :
                      'bg-yellow-500 text-black'
                    )}>
                      {result.status.toUpperCase()}
                    </span>
                    {result.confidence > 0 && (
                      <span className="text-[10px] text-[var(--text-secondary)]">{result.confidence}% confidence</span>
                    )}
                    {result.waf && (
                      <span className="text-[10px] text-red-400">WAF: {result.waf}</span>
                    )}
                    <button
                      onClick={() => navigator.clipboard.writeText(result.payload)}
                      className="ml-auto p-0.5 rounded hover:bg-[var(--bg-secondary)]"
                    >
                      <Copy className="w-3 h-3 text-[var(--text-tertiary)]" />
                    </button>
                  </div>
                  <p className="mt-1 text-[var(--text-primary)] break-all">{result.payload}</p>
                  {result.reflection && (
                    <p className="mt-1 text-[var(--text-tertiary)] break-all">Reflection: {result.reflection}</p>
                  )}
                </div>
              ))}
              <div ref={resultsEndRef} />
            </div>
          </div>
        ) : (
          /* Payload List */
          <>
            {/* Search Bar */}
            <div className="p-3 border-b border-[var(--border-primary)] flex items-center gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-tertiary)]" />
                <input
                  value={query}
                  onChange={e => { setQuery(e.target.value); setDisplayLimit(100) }}
                  placeholder={`Search ${TOTAL_PAYLOADS.toLocaleString()} payloads...`}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
                />
              </div>
              {selectedEncoder && (
                <div className="flex items-center gap-1 px-2 py-1 bg-purple-500/20 rounded text-xs text-purple-400 border border-purple-500/30">
                  <Zap className="w-3 h-3" />
                  Encoding: {selectedEncoder}
                  <button onClick={() => setSelectedEncoder('')} className="ml-1 hover:text-white">×</button>
                </div>
              )}
              <select
                value={selectedEncoder}
                onChange={e => setSelectedEncoder(e.target.value)}
                className="px-2 py-2 text-xs bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded text-[var(--text-primary)]"
              >
                <option value="">Copy as-is</option>
                {Object.keys(ENCODERS).map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <span className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                {totalFiltered.toLocaleString()} results
              </span>
            </div>

            {/* Category description */}
            {selectedCategory && (
              <div className="px-3 py-2 bg-[var(--bg-secondary)] border-b border-[var(--border-primary)]">
                <p className="text-xs text-[var(--text-secondary)]">
                  {CATEGORIES.find(c => c.name === selectedCategory)?.description}
                </p>
              </div>
            )}

            {/* Payload list */}
            <div className="flex-1 overflow-y-auto">
              {filteredEntries.length === 0 ? (
                <div className="flex items-center justify-center h-full text-[var(--text-tertiary)]">
                  <p className="text-sm">No payloads match your search</p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-primary)]">
                  {filteredEntries.map(entry => (
                    <div
                      key={entry.id}
                      className="group px-3 py-2 hover:bg-[var(--bg-secondary)] transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <pre className="text-xs font-mono text-[var(--text-primary)] whitespace-pre-wrap break-all leading-relaxed">
                            {entry.payload}
                          </pre>
                        </div>
                        <button
                          onClick={() => copyPayload(entry)}
                          className="flex-shrink-0 p-1.5 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[var(--bg-tertiary)]"
                          title={selectedEncoder ? `Copy encoded (${selectedEncoder})` : 'Copy payload'}
                        >
                          {copiedId === entry.id ? (
                            <Check className="w-3.5 h-3.5 text-green-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={cn('px-1.5 py-0.5 text-[10px] rounded border', SEVERITY_COLORS[entry.severity || 'info'])}>
                          {entry.severity}
                        </span>
                        <span className="text-[10px] text-[var(--text-tertiary)]">{entry.category}</span>
                        <span className="text-[10px] text-[var(--text-tertiary)]">›</span>
                        <span className="text-[10px] text-[var(--text-tertiary)]">{entry.subcategory}</span>
                        {entry.tags.slice(0, 3).map(tag => (
                          <span key={tag} className="text-[10px] text-[var(--text-tertiary)] bg-[var(--bg-tertiary)] px-1 py-0.5 rounded">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Load more */}
              {totalFiltered > displayLimit && (
                <div className="p-3 text-center">
                  <button
                    onClick={() => setDisplayLimit(prev => prev + 200)}
                    className="px-4 py-2 text-xs bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)] rounded border border-[var(--border-primary)]"
                  >
                    Load more ({Math.min(displayLimit + 200, totalFiltered).toLocaleString()} of {totalFiltered.toLocaleString()})
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
