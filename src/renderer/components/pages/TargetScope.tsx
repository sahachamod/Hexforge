import React, { useState, useEffect } from 'react'
import { Plus, Trash2, Save, Shield, Globe, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

export function TargetScope() {
  const { activeProject, setActiveProject } = useAppStore()
  const [includeHosts, setIncludeHosts] = useState<string[]>([])
  const [excludeHosts, setExcludeHosts] = useState<string[]>([])
  const [includePatterns, setIncludePatterns] = useState<string[]>([])
  const [excludePatterns, setExcludePatterns] = useState<string[]>([])
  const [newIncludeHost, setNewIncludeHost] = useState('')
  const [newExcludeHost, setNewExcludeHost] = useState('')
  const [newIncludePattern, setNewIncludePattern] = useState('')
  const [newExcludePattern, setNewExcludePattern] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (activeProject?.scope) {
      setIncludeHosts(activeProject.scope.includeHosts)
      setExcludeHosts(activeProject.scope.excludeHosts)
      setIncludePatterns(activeProject.scope.includePatterns)
      setExcludePatterns(activeProject.scope.excludePatterns)
    }
  }, [activeProject])

  const addItem = (list: string[], setList: (v: string[]) => void, value: string, clear: () => void) => {
    if (value.trim() && !list.includes(value.trim())) {
      setList([...list, value.trim()])
      clear()
    }
  }

  const removeItem = (list: string[], setList: (v: string[]) => void, index: number) => {
    setList(list.filter((_, i) => i !== index))
  }

  const handleSave = async () => {
    if (!activeProject) return
    const result = await window.omega.projects.update(activeProject.id, {
      scope: { includeHosts, excludeHosts, includePatterns, excludePatterns }
    })
    if (result.success && result.data) {
      setActiveProject(result.data)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  const renderList = (
    title: string,
    items: string[],
    setItems: (v: string[]) => void,
    newValue: string,
    setNewValue: (v: string) => void,
    placeholder: string,
    type: 'include' | 'exclude'
  ) => (
    <div className="bg-surface-1 border border-border rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className={cn('w-2 h-2 rounded-full', type === 'include' ? 'bg-green-500' : 'bg-red-500')} />
        <h3 className="text-xs font-semibold text-text-primary">{title}</h3>
        <span className="text-2xs text-text-muted">({items.length})</span>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          onKeyDown={(e) => e.key === 'Enter' && addItem(items, setItems, newValue, () => setNewValue(''))}
        />
        <button
          onClick={() => addItem(items, setItems, newValue, () => setNewValue(''))}
          className="p-1.5 bg-accent hover:bg-accent-hover text-white rounded-md"
        >
          <Plus size={14} />
        </button>
      </div>
      <div className="space-y-1 max-h-48 overflow-y-auto">
        {items.length === 0 ? (
          <p className="text-2xs text-text-muted py-2 text-center">No entries</p>
        ) : (
          items.map((item, i) => (
            <div key={i} className="flex items-center justify-between px-2 py-1 bg-surface-2 rounded text-xs font-mono text-text-secondary group">
              <span className="truncate">{item}</span>
              <button
                onClick={() => removeItem(items, setItems, i)}
                className="p-0.5 rounded hover:bg-surface-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={12} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Shield size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Scope Configuration</h1>
        <div className="flex-1" />
        <button
          onClick={handleSave}
          className={cn(
            'flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-colors',
            saved ? 'bg-green-500/20 text-green-400' : 'bg-accent hover:bg-accent-hover text-white'
          )}
        >
          <Save size={12} />
          {saved ? 'Saved!' : 'Save Scope'}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl space-y-6">
          <p className="text-xs text-text-secondary">
            Define the scope for your assessment. Only targets matching include rules (and not matching exclude rules) will be tested by active tools.
          </p>
          <div className="grid grid-cols-2 gap-4">
            {renderList('Include Hosts', includeHosts, setIncludeHosts, newIncludeHost, setNewIncludeHost, '*.example.com', 'include')}
            {renderList('Exclude Hosts', excludeHosts, setExcludeHosts, newExcludeHost, setNewExcludeHost, 'admin.example.com', 'exclude')}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {renderList('Include URL Patterns', includePatterns, setIncludePatterns, newIncludePattern, setNewIncludePattern, '/api/*', 'include')}
            {renderList('Exclude URL Patterns', excludePatterns, setExcludePatterns, newExcludePattern, setNewExcludePattern, '/logout', 'exclude')}
          </div>
        </div>
      </div>
    </div>
  )
}
