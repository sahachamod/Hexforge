import React, { useState } from 'react'
import { Search, ArrowRight } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'
import { searchCheatSheets } from '../../data/cheatsheets'

interface SearchResult {
  id: string
  type: 'request' | 'finding' | 'cheatsheet' | 'repeater'
  title: string
  snippet: string
  timestamp?: string
  navigateTo?: string
}

export function SearchPage() {
  const { setCurrentView } = useAppStore()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [activeTab, setActiveTab] = useState<'all' | 'request' | 'finding' | 'cheatsheet'>('all')

  const handleSearch = async () => {
    if (!query.trim()) return
    setSearching(true)
    const allResults: SearchResult[] = []

    try {
      const histRes = await window.omega.history.search(query)
      if (histRes.success && histRes.data) {
        const items = Array.isArray(histRes.data) ? histRes.data : []
        allResults.push(...items.map((t: any) => ({
          id: 'h-' + t.id,
          type: 'request' as const,
          title: `${t.method} ${t.url || t.path || ''}`,
          snippet: `${t.responseStatusCode || '?'} — ${t.host}:${t.port || 443} — ${t.responseLength || 0} bytes`,
          timestamp: t.timestamp || '',
          navigateTo: 'proxy-history',
        })))
      }
    } catch { /* ignore */ }

    try {
      const findRes = await window.omega.findings.list()
      if (findRes.success && findRes.data) {
        const items = Array.isArray(findRes.data) ? findRes.data : []
        const q = query.toLowerCase()
        const matched = items.filter((f: any) =>
          f.title?.toLowerCase().includes(q) || f.description?.toLowerCase().includes(q) || f.category?.toLowerCase().includes(q)
        )
        allResults.push(...matched.map((f: any) => ({
          id: 'f-' + f.id,
          type: 'finding' as const,
          title: f.title,
          snippet: `${f.severity || 'info'} — ${f.category || 'General'} — ${f.description?.substring(0, 100) || ''}`,
          navigateTo: 'findings',
        })))
      }
    } catch { /* ignore */ }

    try {
      const cheatResults = searchCheatSheets(query, undefined, undefined, 50)
      allResults.push(...cheatResults.map(c => ({
        id: 'c-' + c.id,
        type: 'cheatsheet' as const,
        title: `${c.category} — ${c.subcategory}`,
        snippet: c.payload.substring(0, 120),
        navigateTo: 'cheatsheets',
      })))
    } catch { /* ignore */ }

    setResults(allResults)
    setSearching(false)
  }

  const filteredResults = activeTab === 'all' ? results : results.filter(r => r.type === activeTab)

  const typeCounts = {
    all: results.length,
    request: results.filter(r => r.type === 'request').length,
    finding: results.filter(r => r.type === 'finding').length,
    cheatsheet: results.filter(r => r.type === 'cheatsheet').length,
  }

  const highlightMatch = (text: string) => {
    if (!query) return text
    const idx = text.toLowerCase().indexOf(query.toLowerCase())
    if (idx === -1) return text
    return (
      <>
        {text.substring(0, idx)}
        <span className="bg-accent/30 text-accent font-medium">{text.substring(idx, idx + query.length)}</span>
        {text.substring(idx + query.length)}
      </>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-6 border-b border-border bg-surface-1">
        <h1 className="text-xl font-bold text-text-primary mb-4">Search</h1>
        <div className="flex gap-3 max-w-2xl">
          <div className="flex-1 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Search requests, findings, payloads..."
              className="w-full pl-10 pr-4 py-2.5 bg-surface-2 border border-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
              autoFocus
            />
          </div>
          <button onClick={handleSearch} disabled={!query.trim() || searching}
            className="px-5 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-40">
            {searching ? 'Searching...' : 'Search'}
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="flex items-center gap-1 px-4 pt-3 border-b border-border">
          {(['all', 'request', 'finding', 'cheatsheet'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={cn('px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 capitalize transition-colors',
                activeTab === tab ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-secondary')}>
              {tab === 'all' ? 'All' : tab === 'request' ? 'History' : tab === 'finding' ? 'Findings' : 'Payloads'}
              <span className="ml-1 text-2xs opacity-60">({typeCounts[tab]})</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {filteredResults.length === 0 ? (
          <div className="flex items-center justify-center h-full text-text-muted">
            <div className="text-center">
              <Search size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">{query && results.length === 0 && !searching ? 'No results found' : 'Search across HTTP history, findings, and payloads'}</p>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-2">
            <div className="text-xs text-text-muted mb-3">{filteredResults.length} results</div>
            {filteredResults.map((r) => (
              <div key={r.id} onClick={() => r.navigateTo && setCurrentView(r.navigateTo as any)}
                className="p-3 bg-surface-1 border border-border rounded-lg hover:border-accent/30 transition-colors cursor-pointer">
                <div className="flex items-center gap-2 mb-1">
                  <span className={cn('px-1.5 py-0.5 rounded text-2xs font-medium',
                    r.type === 'request' ? 'bg-blue-500/20 text-blue-400' :
                    r.type === 'finding' ? 'bg-orange-500/20 text-orange-400' :
                    'bg-purple-500/20 text-purple-400'
                  )}>{r.type === 'request' ? 'History' : r.type === 'finding' ? 'Finding' : 'Payload'}</span>
                  <span className="text-sm font-medium text-text-primary">{highlightMatch(r.title)}</span>
                  {r.timestamp && <span className="ml-auto text-2xs text-text-muted">{r.timestamp}</span>}
                  <ArrowRight size={12} className="text-text-muted ml-1" />
                </div>
                <p className="text-xs text-text-secondary font-mono line-clamp-2">{highlightMatch(r.snippet)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
