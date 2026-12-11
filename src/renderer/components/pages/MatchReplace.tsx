import React, { useState } from 'react'
import { ArrowLeftRight, Plus, Trash2, GripVertical, Play, Download, Upload, ToggleLeft, ToggleRight, Copy } from 'lucide-react'
import { cn } from '../../lib/utils'

interface MatchReplaceRule {
  id: string
  enabled: boolean
  name: string
  type: 'request' | 'response'
  target: 'url' | 'header' | 'body' | 'status' | 'method'
  match: string
  replace: string
  isRegex: boolean
  caseSensitive: boolean
}

const DEFAULT_RULES: MatchReplaceRule[] = [
  { id: '1', enabled: false, name: 'Remove CSP', type: 'response', target: 'header', match: 'Content-Security-Policy: .*', replace: '', isRegex: true, caseSensitive: false },
  { id: '2', enabled: false, name: 'Add Debug Header', type: 'request', target: 'header', match: '', replace: 'X-Debug: true', isRegex: false, caseSensitive: false },
  { id: '3', enabled: false, name: 'Remove X-Frame-Options', type: 'response', target: 'header', match: 'X-Frame-Options: .*', replace: '', isRegex: true, caseSensitive: false },
  { id: '4', enabled: false, name: 'Downgrade HTTPS', type: 'request', target: 'url', match: 'https://', replace: 'http://', isRegex: false, caseSensitive: false },
]

export function MatchReplace() {
  const [rules, setRules] = useState<MatchReplaceRule[]>(DEFAULT_RULES)
  const [selected, setSelected] = useState<string | null>(null)
  const [testInput, setTestInput] = useState('')
  const [testOutput, setTestOutput] = useState('')
  const [dragIdx, setDragIdx] = useState<number | null>(null)

  const selectedRule = rules.find(r => r.id === selected)

  const addRule = () => {
    const rule: MatchReplaceRule = {
      id: Date.now().toString(),
      enabled: true,
      name: `Rule ${rules.length + 1}`,
      type: 'request',
      target: 'header',
      match: '',
      replace: '',
      isRegex: false,
      caseSensitive: false,
    }
    setRules([...rules, rule])
    setSelected(rule.id)
  }

  const updateRule = (id: string, patch: Partial<MatchReplaceRule>) => {
    setRules(rules.map(r => r.id === id ? { ...r, ...patch } : r))
  }

  const removeRule = (id: string) => {
    setRules(rules.filter(r => r.id !== id))
    if (selected === id) setSelected(null)
  }

  const toggleRule = (id: string) => {
    setRules(rules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r))
  }

  const handleDragStart = (idx: number) => setDragIdx(idx)
  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault()
    if (dragIdx === null || dragIdx === idx) return
    const newRules = [...rules]
    const [moved] = newRules.splice(dragIdx, 1)
    newRules.splice(idx, 0, moved)
    setRules(newRules)
    setDragIdx(idx)
  }
  const handleDragEnd = () => setDragIdx(null)

  const testRule = () => {
    if (!selectedRule || !testInput) return
    try {
      if (selectedRule.isRegex) {
        const flags = selectedRule.caseSensitive ? 'g' : 'gi'
        const re = new RegExp(selectedRule.match, flags)
        setTestOutput(testInput.replace(re, selectedRule.replace))
      } else {
        if (selectedRule.caseSensitive) {
          setTestOutput(testInput.split(selectedRule.match).join(selectedRule.replace))
        } else {
          const re = new RegExp(selectedRule.match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
          setTestOutput(testInput.replace(re, selectedRule.replace))
        }
      }
    } catch (e) {
      setTestOutput(`Error: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const exportRules = () => {
    const blob = new Blob([JSON.stringify(rules, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'omega-match-replace-rules.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const importRules = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      try {
        const text = await file.text()
        const imported = JSON.parse(text) as MatchReplaceRule[]
        setRules([...rules, ...imported.map(r => ({ ...r, id: Date.now().toString() + Math.random() }))])
      } catch { /* ignore bad files */ }
    }
    input.click()
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <ArrowLeftRight size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Match & Replace</h1>
        <span className="text-2xs text-text-muted">{rules.filter(r => r.enabled).length}/{rules.length} active</span>
        <div className="flex-1" />
        <button onClick={importRules} className="flex items-center gap-1 px-2 py-1 text-text-muted hover:text-text-secondary text-xs"><Upload size={12} /> Import</button>
        <button onClick={exportRules} className="flex items-center gap-1 px-2 py-1 text-text-muted hover:text-text-secondary text-xs"><Download size={12} /> Export</button>
        <button onClick={addRule} className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium">
          <Plus size={12} /> Add Rule
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Rules list */}
        <div className="w-96 border-r border-border flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            {rules.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">No rules. Click "Add Rule" to create one.</div>
            ) : rules.map((rule, idx) => (
              <div
                key={rule.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDragEnd={handleDragEnd}
                onClick={() => setSelected(rule.id)}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 border-b border-border cursor-pointer hover:bg-surface-1 transition-colors',
                  selected === rule.id && 'bg-accent-muted'
                )}
              >
                <GripVertical size={12} className="text-text-muted cursor-grab flex-shrink-0" />
                <button onClick={(e) => { e.stopPropagation(); toggleRule(rule.id) }} className="flex-shrink-0">
                  {rule.enabled ? <ToggleRight size={16} className="text-green-400" /> : <ToggleLeft size={16} className="text-text-muted" />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-text-primary truncate">{rule.name}</div>
                  <div className="text-2xs text-text-muted truncate">{rule.type} / {rule.target}: {rule.match || '(empty)'} → {rule.replace || '(delete)'}</div>
                </div>
                <span className={cn('px-1.5 py-0.5 rounded text-2xs', rule.type === 'request' ? 'bg-blue-500/10 text-blue-400' : 'bg-green-500/10 text-green-400')}>
                  {rule.type}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Detail */}
        <div className="flex-1 overflow-y-auto p-4">
          {selectedRule ? (
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-3">
                <input
                  value={selectedRule.name}
                  onChange={(e) => updateRule(selectedRule.id, { name: e.target.value })}
                  className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-sm font-medium text-text-primary focus:outline-none focus:border-accent"
                />
                <button onClick={() => removeRule(selectedRule.id)} className="p-1.5 text-red-400 hover:bg-red-500/10 rounded">
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-muted mb-1 block">Type</label>
                  <select value={selectedRule.type} onChange={(e) => updateRule(selectedRule.id, { type: e.target.value as 'request' | 'response' })}
                    className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent">
                    <option value="request">Request</option>
                    <option value="response">Response</option>
                  </select>
                </div>
                <div>
                  <label className="text-2xs text-text-muted mb-1 block">Target</label>
                  <select value={selectedRule.target} onChange={(e) => updateRule(selectedRule.id, { target: e.target.value as any })}
                    className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent">
                    <option value="url">URL</option>
                    <option value="header">Header</option>
                    <option value="body">Body</option>
                    <option value="status">Status Code</option>
                    <option value="method">Method</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-muted mb-1 block">Match Pattern</label>
                <input value={selectedRule.match} onChange={(e) => updateRule(selectedRule.id, { match: e.target.value })}
                  placeholder="Pattern to match..."
                  className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>

              <div>
                <label className="text-2xs text-text-muted mb-1 block">Replace With</label>
                <input value={selectedRule.replace} onChange={(e) => updateRule(selectedRule.id, { replace: e.target.value })}
                  placeholder="Replacement (empty to delete)..."
                  className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                  <input type="checkbox" checked={selectedRule.isRegex} onChange={(e) => updateRule(selectedRule.id, { isRegex: e.target.checked })}
                    className="rounded border-border" />
                  Regex
                </label>
                <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                  <input type="checkbox" checked={selectedRule.caseSensitive} onChange={(e) => updateRule(selectedRule.id, { caseSensitive: e.target.checked })}
                    className="rounded border-border" />
                  Case Sensitive
                </label>
              </div>

              {/* Test area */}
              <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-text-primary">Test Rule</h3>
                  <button onClick={testRule} disabled={!testInput} className="flex items-center gap-1 px-3 py-1 bg-accent hover:bg-accent-hover text-white rounded text-xs disabled:opacity-40">
                    <Play size={10} /> Test
                  </button>
                </div>
                <textarea value={testInput} onChange={(e) => setTestInput(e.target.value)} placeholder="Paste test input..."
                  className="w-full h-20 p-2 bg-surface-2 border border-border rounded-md font-mono text-2xs text-text-primary resize-none focus:outline-none focus:border-accent" />
                {testOutput && (
                  <div>
                    <label className="text-2xs text-text-muted mb-1 block">Result</label>
                    <pre className="p-2 bg-surface-2 border border-border rounded-md font-mono text-2xs text-green-400 whitespace-pre-wrap">{testOutput}</pre>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              Select a rule to edit, or add a new one
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
