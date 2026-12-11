import React, { useState, useMemo } from 'react'
import { BarChart3, Plus, Trash2, Play, AlertTriangle, X, Globe } from 'lucide-react'
import { cn } from '../../lib/utils'

export function Sequencer() {
  const [tokens, setTokens] = useState<string[]>([])
  const [newToken, setNewToken] = useState('')
  const [bulkInput, setBulkInput] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [analyzed, setAnalyzed] = useState(false)
  const [captureUrl, setCaptureUrl] = useState('')
  const [captureRegex, setCaptureRegex] = useState('Set-Cookie: session=([^;]+)')
  const [captureCount, setCaptureCount] = useState(50)
  const [capturing, setCapturing] = useState(false)
  const [captureProgress, setCaptureProgress] = useState(0)
  const [showCapture, setShowCapture] = useState(false)

  const addToken = () => {
    if (newToken.trim() && !tokens.includes(newToken.trim())) {
      setTokens([...tokens, newToken.trim()])
      setNewToken('')
      setAnalyzed(false)
    }
  }

  const addBulk = () => {
    const newTokens = bulkInput.split('\n').map((t) => t.trim()).filter((t) => t && !tokens.includes(t))
    setTokens([...tokens, ...newTokens])
    setBulkInput('')
    setShowBulk(false)
    setAnalyzed(false)
  }

  const captureTokens = async () => {
    if (!captureUrl) return
    setCapturing(true)
    setCaptureProgress(0)
    const collected: string[] = []
    for (let i = 0; i < captureCount; i++) {
      try {
        const res = await window.omega.repeater.send({
          url: captureUrl, method: 'GET', headers: { 'User-Agent': 'HexForge/1.0' }, body: '', followRedirects: false
        })
        if (res.success && res.data) {
          const resp = res.data as any
          const allText = JSON.stringify(resp.headers || resp.responseHeaders || {}) + '\n' + (resp.body || resp.responseBody || '')
          const regex = new RegExp(captureRegex)
          const match = allText.match(regex)
          if (match?.[1]) collected.push(match[1])
        }
      } catch { break }
      setCaptureProgress(i + 1)
    }
    setTokens(prev => [...prev, ...collected.filter(t => !prev.includes(t))])
    setCapturing(false)
    setAnalyzed(false)
  }

  const analysis = useMemo(() => {
    if (tokens.length === 0 || !analyzed) return null
    const allChars: Record<string, number> = {}
    let totalChars = 0
    tokens.forEach((t) => {
      for (const c of t) { allChars[c] = (allChars[c] || 0) + 1; totalChars++ }
    })

    const uniqueTokens = new Set(tokens).size
    const lengths = tokens.map((t) => t.length)
    const avgLength = lengths.reduce((a, b) => a + b, 0) / lengths.length
    const minLength = Math.min(...lengths)
    const maxLength = Math.max(...lengths)

    const charEntries = Object.entries(allChars).sort((a, b) => b[1] - a[1])
    const maxFreq = charEntries[0]?.[1] || 1

    // Shannon entropy
    let entropy = 0
    for (const [, count] of charEntries) {
      const p = count / totalChars
      if (p > 0) entropy -= p * Math.log2(p)
    }

    // Chi-squared test against uniform distribution
    const expectedFreq = totalChars / charEntries.length
    let chiSquared = 0
    for (const [, count] of charEntries) {
      chiSquared += Math.pow(count - expectedFreq, 2) / expectedFreq
    }

    // FIPS 140-2 monobit test approximation
    const binaryString = tokens.join('').split('').map(c => c.charCodeAt(0).toString(2)).join('')
    const ones = (binaryString.match(/1/g) || []).length
    const zeros = binaryString.length - ones
    const monobitRatio = ones / binaryString.length
    const fipsMonobit = monobitRatio >= 0.4 && monobitRatio <= 0.6

    // Quality rating
    let quality: 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Very Poor'
    let qualityColor: string
    if (entropy >= 5 && uniqueTokens === tokens.length && fipsMonobit) { quality = 'Excellent'; qualityColor = 'text-green-400' }
    else if (entropy >= 4 && uniqueTokens >= tokens.length * 0.95) { quality = 'Good'; qualityColor = 'text-green-400' }
    else if (entropy >= 3 && uniqueTokens >= tokens.length * 0.8) { quality = 'Fair'; qualityColor = 'text-yellow-400' }
    else if (entropy >= 2) { quality = 'Poor'; qualityColor = 'text-orange-400' }
    else { quality = 'Very Poor'; qualityColor = 'text-red-400' }

    const bitsOfRandomness = entropy * avgLength

    return {
      total: tokens.length, unique: uniqueTokens,
      uniquePct: ((uniqueTokens / tokens.length) * 100).toFixed(1),
      avgLength: avgLength.toFixed(1), minLength, maxLength,
      charDistribution: charEntries.slice(0, 40), maxFreq, totalChars,
      distinctChars: charEntries.length,
      entropy: entropy.toFixed(3), bitsOfRandomness: bitsOfRandomness.toFixed(1),
      chiSquared: chiSquared.toFixed(2), fipsMonobit,
      quality, qualityColor,
    }
  }, [tokens, analyzed])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <BarChart3 size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Sequencer</h1>
        <span className="text-2xs text-text-muted">{tokens.length} tokens</span>
        <div className="flex-1" />
        <button onClick={() => setShowCapture(!showCapture)}
          className="flex items-center gap-1 px-3 py-1.5 bg-surface-2 border border-border hover:bg-surface-3 rounded-md text-xs text-text-secondary">
          <Globe size={12} /> Capture from URL
        </button>
        <button onClick={() => { setAnalyzed(true) }} disabled={tokens.length < 2}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
          <Play size={12} /> Analyze
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl space-y-6">
          {/* Capture from URL */}
          {showCapture && (
            <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
              <h2 className="text-xs font-semibold text-text-primary flex items-center gap-2">
                <Globe size={14} className="text-accent" /> Token Capture
              </h2>
              <div className="flex items-center gap-2">
                <input value={captureUrl} onChange={(e) => setCaptureUrl(e.target.value)} placeholder="https://target.com/login"
                  className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                <input type="number" value={captureCount} onChange={(e) => setCaptureCount(parseInt(e.target.value) || 50)} min={2} max={500}
                  className="w-20 px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent" />
                <button onClick={captureTokens} disabled={!captureUrl || capturing}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium disabled:opacity-40">
                  <Play size={12} /> {capturing ? `${captureProgress}/${captureCount}` : 'Capture'}
                </button>
              </div>
              <div>
                <label className="text-2xs text-text-muted mb-1 block">Token Extraction Regex (capture group 1)</label>
                <input value={captureRegex} onChange={(e) => setCaptureRegex(e.target.value)}
                  className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>
              {capturing && (
                <div className="w-full bg-surface-2 rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-accent transition-all" style={{ width: `${(captureProgress / captureCount) * 100}%` }} />
                </div>
              )}
            </div>
          )}

          {/* Manual input */}
          <div className="bg-surface-1 border border-border rounded-lg p-4">
            <h2 className="text-xs font-semibold text-text-primary mb-3">Token Collection</h2>
            <div className="flex items-center gap-2 mb-3">
              <input type="text" value={newToken} onChange={(e) => setNewToken(e.target.value)} placeholder="Enter a token..."
                className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                onKeyDown={(e) => e.key === 'Enter' && addToken()} />
              <button onClick={addToken} className="p-1.5 bg-accent hover:bg-accent-hover text-white rounded-md"><Plus size={14} /></button>
              <button onClick={() => setShowBulk(!showBulk)} className="px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-secondary hover:bg-surface-3">Bulk</button>
              <button onClick={() => { setTokens([]); setAnalyzed(false) }} className="p-1.5 rounded hover:bg-surface-2 text-text-muted"><Trash2 size={14} /></button>
            </div>
            {showBulk && (
              <div className="mb-3">
                <textarea value={bulkInput} onChange={(e) => setBulkInput(e.target.value)} placeholder="Paste tokens, one per line..."
                  className="w-full h-24 p-3 bg-surface-2 border border-border rounded-md font-mono text-xs text-text-primary resize-none focus:outline-none focus:border-accent" />
                <button onClick={addBulk} className="mt-1 px-3 py-1 bg-accent hover:bg-accent-hover text-white rounded-md text-xs">Add All</button>
              </div>
            )}
            <div className="max-h-32 overflow-y-auto space-y-0.5">
              {tokens.slice(-20).map((t, i) => (
                <div key={i} className="flex items-center justify-between px-2 py-0.5 bg-surface-2 rounded text-2xs font-mono text-text-secondary">
                  <span className="truncate">{t}</span>
                  <button onClick={() => { setTokens(tokens.filter((_, idx) => idx !== tokens.length - 20 + i)); setAnalyzed(false) }}
                    className="p-0.5 text-text-muted hover:text-red-400"><X size={10} /></button>
                </div>
              ))}
              {tokens.length > 20 && <p className="text-2xs text-text-muted text-center py-1">...and {tokens.length - 20} more</p>}
            </div>
          </div>

          {tokens.length > 0 && tokens.length < 100 && (
            <div className="p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg flex items-center gap-2">
              <AlertTriangle size={14} className="text-orange-400 flex-shrink-0" />
              <p className="text-2xs text-text-secondary">Small sample size ({tokens.length} tokens). Collect at least 100 for meaningful analysis.</p>
            </div>
          )}

          {/* Results */}
          {analyzed && analysis && (
            <div className="space-y-4">
              <div className="grid grid-cols-5 gap-3">
                {[
                  { label: 'Total Tokens', value: analysis.total },
                  { label: 'Unique', value: `${analysis.unique} (${analysis.uniquePct}%)` },
                  { label: 'Entropy', value: `${analysis.entropy} bits/char` },
                  { label: 'Bits of Randomness', value: analysis.bitsOfRandomness },
                  { label: 'Quality', value: analysis.quality, color: analysis.qualityColor },
                ].map((s) => (
                  <div key={s.label} className="bg-surface-1 border border-border rounded-lg p-3">
                    <span className="text-2xs text-text-muted">{s.label}</span>
                    <div className={cn('text-sm font-bold text-text-primary mt-0.5', (s as any).color)}>{s.value}</div>
                  </div>
                ))}
              </div>

              {/* Statistical tests */}
              <div className="bg-surface-1 border border-border rounded-lg p-4">
                <h3 className="text-xs font-semibold text-text-primary mb-3">Statistical Tests</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className={cn('p-3 rounded-lg border', analysis.fipsMonobit ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/30 bg-red-500/5')}>
                    <div className="text-2xs text-text-muted">FIPS 140-2 Monobit</div>
                    <div className={cn('text-xs font-bold mt-1', analysis.fipsMonobit ? 'text-green-400' : 'text-red-400')}>
                      {analysis.fipsMonobit ? 'PASS' : 'FAIL'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-border bg-surface-2">
                    <div className="text-2xs text-text-muted">Chi-Squared</div>
                    <div className="text-xs font-bold text-text-primary mt-1">{analysis.chiSquared}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-border bg-surface-2">
                    <div className="text-2xs text-text-muted">Length Range</div>
                    <div className="text-xs font-bold text-text-primary mt-1">{analysis.minLength} — {analysis.maxLength} (avg {analysis.avgLength})</div>
                  </div>
                </div>
              </div>

              <div className="bg-surface-1 border border-border rounded-lg p-4">
                <h3 className="text-xs font-semibold text-text-primary mb-3">
                  Character Distribution ({analysis.distinctChars} distinct)
                </h3>
                <div className="space-y-1">
                  {analysis.charDistribution.map(([char, count]) => (
                    <div key={char} className="flex items-center gap-2 text-2xs">
                      <span className="w-8 font-mono text-text-primary text-right">{char === ' ' ? 'SPC' : char}</span>
                      <div className="flex-1 h-3 bg-surface-2 rounded overflow-hidden">
                        <div className="h-full bg-accent rounded" style={{ width: `${(count / analysis.maxFreq) * 100}%` }} />
                      </div>
                      <span className="w-16 text-text-muted text-right">{count} ({((count / analysis.totalChars) * 100).toFixed(1)}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
