import React, { useState, useEffect, useMemo } from 'react'
import { Upload, Trash2, ArrowLeftRight, Binary } from 'lucide-react'
import { cn } from '../../lib/utils'

interface HistoryItem {
  id: string
  method: string
  url: string
  requestHeaders: Record<string, string>
  requestBody: string | null
  responseStatusCode: number
  responseHeaders: Record<string, string> | null
  responseBody: string | null
  timestamp: string
}

function formatRequest(item: HistoryItem): string {
  const lines: string[] = []
  lines.push(`${item.method} ${item.url}`)
  lines.push(`Status: ${item.responseStatusCode}`)
  lines.push(`Time: ${item.timestamp}`)
  lines.push('')
  lines.push('--- Request Headers ---')
  if (item.requestHeaders) {
    for (const [k, v] of Object.entries(item.requestHeaders)) {
      lines.push(`${k}: ${v}`)
    }
  }
  if (item.requestBody) {
    lines.push('')
    lines.push('--- Request Body ---')
    try { lines.push(JSON.stringify(JSON.parse(item.requestBody), null, 2)) } catch { lines.push(item.requestBody) }
  }
  if (item.responseHeaders) {
    lines.push('')
    lines.push('--- Response Headers ---')
    for (const [k, v] of Object.entries(item.responseHeaders)) {
      lines.push(`${k}: ${v}`)
    }
  }
  if (item.responseBody) {
    lines.push('')
    lines.push('--- Response Body ---')
    try { lines.push(JSON.stringify(JSON.parse(item.responseBody), null, 2)) } catch { lines.push(item.responseBody.substring(0, 5000)) }
  }
  return lines.join('\n')
}

function toHexDump(str: string): { offset: string; hex: string; ascii: string }[] {
  const bytes = new TextEncoder().encode(str)
  const lines: { offset: string; hex: string; ascii: string }[] = []
  for (let i = 0; i < bytes.length; i += 16) {
    const chunk = bytes.slice(i, i + 16)
    const offset = i.toString(16).padStart(8, '0')
    const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' ')
    const ascii = Array.from(chunk).map(b => (b >= 32 && b < 127) ? String.fromCharCode(b) : '.').join('')
    lines.push({ offset, hex, ascii })
  }
  return lines
}

function HistoryPicker({ onSelect, onClose }: { onSelect: (item: HistoryItem) => void; onClose: () => void }) {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [filter, setFilter] = useState('')

  useEffect(() => {
    window.omega.history.list({ limit: 500 }).then(res => {
      if (res.success && res.data) {
        const data = Array.isArray(res.data) ? res.data : (res.data as any).items || (res.data as any).transactions || []
        setItems(data as HistoryItem[])
      }
    })
  }, [])

  const filtered = items.filter(i =>
    !filter || i.url.toLowerCase().includes(filter.toLowerCase()) || i.method.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-surface-0 border border-border rounded-lg w-[600px] max-h-[400px] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="p-3 border-b border-border">
          <input autoFocus value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter by URL or method..."
            className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent" />
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-text-muted">
              {items.length === 0 ? 'No history items. Send some requests first.' : 'No matches.'}
            </div>
          ) : filtered.map(item => (
            <button key={item.id} onClick={() => { onSelect(item); onClose() }}
              className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-surface-2 border-b border-border-muted transition-colors">
              <span className={cn('text-2xs font-mono font-bold w-12',
                item.method === 'GET' ? 'text-green-400' : item.method === 'POST' ? 'text-blue-400' : 'text-orange-400'
              )}>{item.method}</span>
              <span className="text-xs text-text-primary truncate flex-1 font-mono">{item.url}</span>
              <span className={cn('text-2xs', item.responseStatusCode < 300 ? 'text-green-400' : item.responseStatusCode < 400 ? 'text-yellow-400' : 'text-red-400')}>
                {item.responseStatusCode}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Comparer() {
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [mode, setMode] = useState<'text' | 'words' | 'chars'>('text')
  const [diffView, setDiffView] = useState<'text' | 'hex'>('text')
  const [showPicker, setShowPicker] = useState<'left' | 'right' | null>(null)

  const diff = useMemo(() => {
    const leftLines = left.split('\n')
    const rightLines = right.split('\n')
    const maxLines = Math.max(leftLines.length, rightLines.length)
    let additions = 0, deletions = 0, unchanged = 0

    const lines = Array.from({ length: maxLines }, (_, i) => {
      const l = leftLines[i] ?? ''
      const r = rightLines[i] ?? ''
      const differs = l !== r
      if (differs) {
        if (l && !r) deletions++
        else if (!l && r) additions++
        else { additions++; deletions++ }
      } else {
        unchanged++
      }
      return { lineNum: i + 1, left: l, right: r, differs }
    })

    return { lines, additions, deletions, unchanged, total: maxLines }
  }, [left, right])

  const hexDiff = useMemo(() => {
    const leftHex = toHexDump(left)
    const rightHex = toHexDump(right)
    const maxLines = Math.max(leftHex.length, rightHex.length)
    return Array.from({ length: maxLines }, (_, i) => ({
      lineNum: i,
      left: leftHex[i] || { offset: '', hex: '', ascii: '' },
      right: rightHex[i] || { offset: '', hex: '', ascii: '' },
      differs: leftHex[i]?.hex !== rightHex[i]?.hex,
    }))
  }, [left, right])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Comparer</h1>
        <div className="flex border border-border rounded-md overflow-hidden ml-4">
          {(['text', 'words', 'chars'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)}
              className={cn('px-3 py-1 text-xs font-medium capitalize transition-colors',
                mode === m ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
              {m}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-3 text-2xs">
          <span className="text-green-400">+{diff.additions}</span>
          <span className="text-red-400">-{diff.deletions}</span>
          <span className="text-text-muted">{diff.unchanged} same</span>
        </div>
        <div className="flex border border-border rounded-md overflow-hidden">
          <button onClick={() => setDiffView('text')}
            className={cn('px-2 py-1 text-xs font-medium', diffView === 'text' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
            Text
          </button>
          <button onClick={() => setDiffView('hex')}
            className={cn('flex items-center gap-1 px-2 py-1 text-xs font-medium', diffView === 'hex' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
            <Binary size={11} /> Hex
          </button>
        </div>
        <button onClick={() => { setLeft(right); setRight(left) }} className="flex items-center gap-1 px-2 py-1 text-text-muted hover:text-text-secondary text-xs">
          <ArrowLeftRight size={12} /> Swap
        </button>
      </div>

      <div className="flex-1 grid grid-cols-2 divide-x divide-border overflow-hidden">
        <div className="flex flex-col overflow-hidden">
          <div className="flex items-center px-3 py-1.5 border-b border-border bg-surface-2">
            <span className="text-2xs font-medium text-text-muted flex-1">Item 1</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setShowPicker('left')} className="flex items-center gap-1 px-2 py-0.5 text-2xs text-accent hover:text-accent-hover">
                <Upload size={10} /> Load from History
              </button>
              <button onClick={() => setLeft('')} className="text-text-muted hover:text-text-secondary p-0.5"><Trash2 size={10} /></button>
            </div>
          </div>
          <textarea value={left} onChange={(e) => setLeft(e.target.value)} placeholder="Paste first item or load from history..."
            className="flex-1 p-3 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none" spellCheck={false} />
        </div>
        <div className="flex flex-col overflow-hidden">
          <div className="flex items-center px-3 py-1.5 border-b border-border bg-surface-2">
            <span className="text-2xs font-medium text-text-muted flex-1">Item 2</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setShowPicker('right')} className="flex items-center gap-1 px-2 py-0.5 text-2xs text-accent hover:text-accent-hover">
                <Upload size={10} /> Load from History
              </button>
              <button onClick={() => setRight('')} className="text-text-muted hover:text-text-secondary p-0.5"><Trash2 size={10} /></button>
            </div>
          </div>
          <textarea value={right} onChange={(e) => setRight(e.target.value)} placeholder="Paste second item or load from history..."
            className="flex-1 p-3 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none" spellCheck={false} />
        </div>
      </div>

      {/* Diff View */}
      {(left || right) && (
        <div className="h-56 border-t border-border overflow-y-auto">
          <div className="px-3 py-1.5 border-b border-border bg-surface-2 text-2xs font-medium text-text-muted sticky top-0 z-10 flex items-center gap-3">
            <span>Differences ({diff.additions + diff.deletions} lines differ)</span>
          </div>
          {diffView === 'text' ? (
            <div className="font-mono text-2xs">
              {diff.lines.map(({ lineNum, left: l, right: r, differs }) => (
                <div key={lineNum} className={cn('flex border-b border-border-muted', differs && 'bg-orange-500/5')}>
                  <span className="w-10 text-right pr-2 py-0.5 text-text-muted select-none border-r border-border-muted">{lineNum}</span>
                  <span className={cn('flex-1 px-2 py-0.5 whitespace-pre', differs ? 'text-red-400 bg-red-500/5' : 'text-text-secondary')}>{l || ' '}</span>
                  <span className="w-px bg-border" />
                  <span className={cn('flex-1 px-2 py-0.5 whitespace-pre', differs ? 'text-green-400 bg-green-500/5' : 'text-text-secondary')}>{r || ' '}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="font-mono text-2xs">
              {hexDiff.map(({ lineNum, left: l, right: r, differs }) => (
                <div key={lineNum} className={cn('flex border-b border-border-muted', differs && 'bg-orange-500/5')}>
                  <div className={cn('flex-1 flex px-1 py-0.5', differs ? 'bg-red-500/5' : '')}>
                    <span className="text-text-muted w-16 shrink-0">{l.offset}</span>
                    <span className={cn('flex-1', differs ? 'text-red-400' : 'text-text-secondary')}>{l.hex}</span>
                    <span className="text-text-muted ml-2 w-16">{l.ascii}</span>
                  </div>
                  <span className="w-px bg-border" />
                  <div className={cn('flex-1 flex px-1 py-0.5', differs ? 'bg-green-500/5' : '')}>
                    <span className="text-text-muted w-16 shrink-0">{r.offset}</span>
                    <span className={cn('flex-1', differs ? 'text-green-400' : 'text-text-secondary')}>{r.hex}</span>
                    <span className="text-text-muted ml-2 w-16">{r.ascii}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showPicker && (
        <HistoryPicker
          onClose={() => setShowPicker(null)}
          onSelect={(item) => {
            const text = formatRequest(item)
            if (showPicker === 'left') setLeft(text)
            else setRight(text)
          }}
        />
      )}
    </div>
  )
}
