import React, { useState } from 'react'
import { Code2, Play, AlertTriangle, Search } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DomFinding {
  id: string
  type: 'source' | 'sink' | 'dangerous-pattern' | 'event-handler' | 'inline-script'
  description: string
  location: string
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  code: string
  lineNumber: number
  context: string
}

const KNOWN_SOURCES = [
  'document.URL', 'document.documentURI', 'document.referrer', 'document.cookie',
  'document.baseURI', 'document.domain',
  'location', 'location.href', 'location.search', 'location.hash', 'location.pathname',
  'location.origin', 'location.protocol', 'location.host', 'location.hostname', 'location.port',
  'window.name', 'window.location',
  'history.pushState', 'history.replaceState',
  'postMessage', 'addEventListener("message"',
  'localStorage.getItem', 'sessionStorage.getItem',
  'IndexedDB', 'WebSocket',
  'URLSearchParams', 'URL(', 'new URL(',
  'XMLHttpRequest.responseText', 'XMLHttpRequest.responseURL',
  'fetch(', 'Response.text()', 'Response.json()',
]

const KNOWN_SINKS = [
  'eval(', 'setTimeout(', 'setInterval(', 'Function(',
  'document.write(', 'document.writeln(',
  'innerHTML', 'outerHTML', 'insertAdjacentHTML',
  'element.src', 'element.href', 'element.action', 'element.formAction',
  'element.srcdoc', 'element.data', 'element.codebase',
  'element.setAttribute("on', 'element.setAttribute("src', 'element.setAttribute("href',
  'location.assign(', 'location.replace(', 'location.href=',
  'window.open(',
  'jQuery.html(', '$.html(', 'jQuery.append(', '$.append(',
  'jQuery.prepend(', 'jQuery.after(', 'jQuery.before(',
  '$.globalEval(', 'jQuery.parseHTML(',
  'Handlebars.SafeString', 'Mustache.render',
  'React.dangerouslySetInnerHTML', 'v-html',
  'DOMParser.parseFromString(',
  'Range.createContextualFragment(',
  'document.implementation.createHTMLDocument(',
]

const DANGEROUS_PATTERNS = [
  { pattern: /eval\s*\(/, label: 'eval() usage', severity: 'critical' as const },
  { pattern: /innerHTML\s*=/, label: 'innerHTML assignment', severity: 'high' as const },
  { pattern: /outerHTML\s*=/, label: 'outerHTML assignment', severity: 'high' as const },
  { pattern: /document\.write\s*\(/, label: 'document.write()', severity: 'high' as const },
  { pattern: /document\.writeln\s*\(/, label: 'document.writeln()', severity: 'high' as const },
  { pattern: /setTimeout\s*\(\s*['"`]/, label: 'setTimeout with string arg', severity: 'high' as const },
  { pattern: /setInterval\s*\(\s*['"`]/, label: 'setInterval with string arg', severity: 'high' as const },
  { pattern: /new\s+Function\s*\(/, label: 'new Function() constructor', severity: 'critical' as const },
  { pattern: /\.insertAdjacentHTML\s*\(/, label: 'insertAdjacentHTML()', severity: 'high' as const },
  { pattern: /location\s*=\s*/, label: 'location assignment (open redirect)', severity: 'medium' as const },
  { pattern: /location\.href\s*=/, label: 'location.href assignment', severity: 'medium' as const },
  { pattern: /location\.replace\s*\(/, label: 'location.replace()', severity: 'medium' as const },
  { pattern: /window\.open\s*\(/, label: 'window.open()', severity: 'medium' as const },
  { pattern: /postMessage\s*\(/, label: 'postMessage() without origin check', severity: 'medium' as const },
  { pattern: /addEventListener\s*\(\s*['"]message['"]/, label: 'message event listener', severity: 'medium' as const },
  { pattern: /dangerouslySetInnerHTML/, label: 'React dangerouslySetInnerHTML', severity: 'high' as const },
  { pattern: /v-html/, label: 'Vue v-html directive', severity: 'high' as const },
  { pattern: /\$\(\s*['"]</, label: 'jQuery HTML string selector', severity: 'high' as const },
  { pattern: /\.html\s*\(/, label: 'jQuery .html() sink', severity: 'medium' as const },
  { pattern: /\.append\s*\(\s*['"]</, label: 'jQuery .append() with HTML', severity: 'medium' as const },
  { pattern: /createContextualFragment/, label: 'createContextualFragment()', severity: 'high' as const },
  { pattern: /srcdoc\s*=/, label: 'iframe srcdoc assignment', severity: 'high' as const },
]

export function DomAnalysis() {
  const [url, setUrl] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [findings, setFindings] = useState<DomFinding[]>([])
  const [selectedFinding, setSelectedFinding] = useState<DomFinding | null>(null)
  const [htmlContent, setHtmlContent] = useState('')

  const analyzeHtml = (html: string, sourceUrl: string) => {
    const results: DomFinding[] = []
    const lines = html.split('\n')
    let findingId = 0

    lines.forEach((line, lineIdx) => {
      for (const src of KNOWN_SOURCES) {
        if (line.includes(src)) {
          results.push({
            id: String(++findingId),
            type: 'source',
            description: `DOM XSS Source: ${src}`,
            location: `${sourceUrl}:${lineIdx + 1}`,
            severity: 'medium',
            code: line.trim(),
            lineNumber: lineIdx + 1,
            context: lines.slice(Math.max(0, lineIdx - 2), lineIdx + 3).join('\n'),
          })
        }
      }

      for (const sink of KNOWN_SINKS) {
        if (line.includes(sink)) {
          results.push({
            id: String(++findingId),
            type: 'sink',
            description: `DOM XSS Sink: ${sink}`,
            location: `${sourceUrl}:${lineIdx + 1}`,
            severity: 'high',
            code: line.trim(),
            lineNumber: lineIdx + 1,
            context: lines.slice(Math.max(0, lineIdx - 2), lineIdx + 3).join('\n'),
          })
        }
      }

      for (const dp of DANGEROUS_PATTERNS) {
        if (dp.pattern.test(line)) {
          results.push({
            id: String(++findingId),
            type: 'dangerous-pattern',
            description: `Dangerous Pattern: ${dp.label}`,
            location: `${sourceUrl}:${lineIdx + 1}`,
            severity: dp.severity,
            code: line.trim(),
            lineNumber: lineIdx + 1,
            context: lines.slice(Math.max(0, lineIdx - 2), lineIdx + 3).join('\n'),
          })
        }
      }

      if (/<script[^>]*>/.test(line) && !/<script[^>]*src=/.test(line)) {
        results.push({
          id: String(++findingId),
          type: 'inline-script',
          description: 'Inline script block detected',
          location: `${sourceUrl}:${lineIdx + 1}`,
          severity: 'info',
          code: line.trim(),
          lineNumber: lineIdx + 1,
          context: lines.slice(lineIdx, lineIdx + 5).join('\n'),
        })
      }

      if (/\bon\w+\s*=\s*["']/.test(line)) {
        results.push({
          id: String(++findingId),
          type: 'event-handler',
          description: 'Inline event handler attribute',
          location: `${sourceUrl}:${lineIdx + 1}`,
          severity: 'low',
          code: line.trim(),
          lineNumber: lineIdx + 1,
          context: lines.slice(Math.max(0, lineIdx - 1), lineIdx + 2).join('\n'),
        })
      }
    })

    const deduped = results.filter((r, i, arr) => arr.findIndex(x => x.description === r.description && x.lineNumber === r.lineNumber) === i)
    deduped.sort((a, b) => {
      const sev = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
      return (sev[a.severity] || 4) - (sev[b.severity] || 4)
    })
    return deduped
  }

  const handleAnalyze = async () => {
    if (!url) return
    setAnalyzing(true)
    setFindings([])
    setSelectedFinding(null)
    try {
      const res = await window.omega.repeater.send({
        url, method: 'GET', headers: { 'User-Agent': 'HexForge/1.0 DOM-Analyzer' }, body: '', followRedirects: true
      })
      if (res.success && res.data) {
        const resp = res.data as any
        const body = resp.body || resp.responseBody || ''
        setHtmlContent(body)
        const results = analyzeHtml(body, url)
        setFindings(results)
      }
    } catch { /* ignore */ }
    setAnalyzing(false)
  }

  const severityColor = (s: string) => {
    switch (s) {
      case 'critical': return 'text-red-500 bg-red-500/10'
      case 'high': return 'text-red-400 bg-red-500/10'
      case 'medium': return 'text-orange-400 bg-orange-500/10'
      case 'low': return 'text-yellow-400 bg-yellow-500/10'
      default: return 'text-blue-400 bg-blue-500/10'
    }
  }

  const critCount = findings.filter(f => f.severity === 'critical').length
  const highCount = findings.filter(f => f.severity === 'high').length
  const medCount = findings.filter(f => f.severity === 'medium').length

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Code2 size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">DOM Analysis</h1>
        {findings.length > 0 && (
          <div className="flex items-center gap-2 text-2xs">
            {critCount > 0 && <span className="text-red-500">{critCount} critical</span>}
            {highCount > 0 && <span className="text-red-400">{highCount} high</span>}
            {medCount > 0 && <span className="text-orange-400">{medCount} medium</span>}
            <span className="text-text-muted">{findings.length} total</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://target.example.com/page"
          className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()} />
        <button onClick={handleAnalyze} disabled={!url || analyzing}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
          <Play size={12} /> {analyzing ? 'Analyzing...' : 'Analyze'}
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-96 border-r border-border overflow-y-auto">
          <div className="p-3 border-b border-border">
            <h3 className="text-2xs font-semibold text-text-primary mb-2">Known DOM XSS Sources ({KNOWN_SOURCES.length})</h3>
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
              {KNOWN_SOURCES.slice(0, 20).map((s) => (
                <span key={s} className="px-1.5 py-0.5 bg-orange-500/10 text-orange-400 rounded text-2xs font-mono">{s}</span>
              ))}
              {KNOWN_SOURCES.length > 20 && <span className="text-2xs text-text-muted">+{KNOWN_SOURCES.length - 20} more</span>}
            </div>
          </div>
          <div className="p-3 border-b border-border">
            <h3 className="text-2xs font-semibold text-text-primary mb-2">Known DOM XSS Sinks ({KNOWN_SINKS.length})</h3>
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
              {KNOWN_SINKS.slice(0, 20).map((s) => (
                <span key={s} className="px-1.5 py-0.5 bg-red-500/10 text-red-400 rounded text-2xs font-mono">{s}</span>
              ))}
              {KNOWN_SINKS.length > 20 && <span className="text-2xs text-text-muted">+{KNOWN_SINKS.length - 20} more</span>}
            </div>
          </div>
          <div className="p-3 border-b border-border">
            <h3 className="text-2xs font-semibold text-text-primary mb-2">Dangerous Patterns ({DANGEROUS_PATTERNS.length})</h3>
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
              {DANGEROUS_PATTERNS.map((dp) => (
                <span key={dp.label} className={cn('px-1.5 py-0.5 rounded text-2xs font-mono', severityColor(dp.severity))}>{dp.label}</span>
              ))}
            </div>
          </div>

          <div className="p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-2xs font-semibold text-text-primary">Findings ({findings.length})</h3>
            </div>
            {findings.length === 0 ? (
              <p className="text-2xs text-text-muted py-4 text-center">
                {analyzing ? 'Analyzing page DOM...' : 'No findings yet. Enter a URL and click Analyze.'}
              </p>
            ) : (
              <div className="space-y-1">
                {findings.map((f) => (
                  <button key={f.id} onClick={() => setSelectedFinding(f)}
                    className={cn('w-full text-left p-2 rounded-md text-xs hover:bg-surface-2 transition-colors',
                      selectedFinding?.id === f.id && 'bg-accent-muted')}>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={cn('px-1 py-0.5 rounded text-2xs font-medium capitalize', severityColor(f.severity))}>{f.severity}</span>
                      <span className="text-text-primary font-medium truncate flex-1">{f.description}</span>
                    </div>
                    <span className="text-2xs text-text-muted font-mono">Line {f.lineNumber}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {selectedFinding ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className={cn('px-2 py-0.5 rounded text-xs font-medium capitalize', severityColor(selectedFinding.severity))}>
                  {selectedFinding.severity}
                </span>
                <span className="text-xs font-medium text-text-primary capitalize">{selectedFinding.type.replace(/-/g, ' ')}</span>
                <span className="text-2xs text-text-muted ml-auto">Line {selectedFinding.lineNumber}</span>
              </div>
              <h2 className="text-sm font-semibold text-text-primary">{selectedFinding.description}</h2>
              <div>
                <span className="text-2xs text-text-muted">Location</span>
                <div className="text-xs font-mono text-text-secondary mt-0.5">{selectedFinding.location}</div>
              </div>
              <div>
                <span className="text-2xs text-text-muted">Code</span>
                <pre className="mt-1 p-3 bg-surface-2 rounded-md font-mono text-2xs text-text-secondary overflow-x-auto">{selectedFinding.code}</pre>
              </div>
              <div>
                <span className="text-2xs text-text-muted">Context (surrounding lines)</span>
                <pre className="mt-1 p-3 bg-surface-2 rounded-md font-mono text-2xs text-text-secondary overflow-x-auto whitespace-pre-wrap">{selectedFinding.context}</pre>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              {findings.length > 0 ? 'Select a finding to view details' : 'Enter a URL and click Analyze to scan for DOM XSS vectors'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
