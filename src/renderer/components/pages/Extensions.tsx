import React, { useState } from 'react'
import { Puzzle, Trash2, Settings, Power, PowerOff, Search, Package, Code, Play, Save, Scan, Binary, Wrench, FileText } from 'lucide-react'
import { cn } from '../../lib/utils'

interface Extension {
  id: string
  name: string
  version: string
  author: string
  description: string
  enabled: boolean
  category: 'scanner' | 'encoder' | 'utility' | 'reporting'
  builtIn: boolean
}

interface CustomScript {
  id: string
  name: string
  code: string
  enabled: boolean
  type: 'request' | 'response' | 'transform'
}

const BUILT_IN_EXTENSIONS: Extension[] = [
  { id: 'xss-scanner', name: 'XSS Scanner', version: '2.0.0', author: 'HexForge', description: 'Active XSS vulnerability detection with payload generation, reflection analysis, and WAF bypass techniques', enabled: true, category: 'scanner', builtIn: true },
  { id: 'sqli-scanner', name: 'SQL Injection Scanner', version: '2.0.0', author: 'HexForge', description: 'Union-based, blind, time-based, and error-based SQL injection testing for MySQL, PostgreSQL, MSSQL, SQLite', enabled: true, category: 'scanner', builtIn: true },
  { id: 'cors-scanner', name: 'CORS Misconfiguration', version: '1.5.0', author: 'HexForge', description: 'Detect CORS misconfigurations including wildcard origins, null origin, and credential leaks', enabled: true, category: 'scanner', builtIn: true },
  { id: 'header-scanner', name: 'Security Headers', version: '1.5.0', author: 'HexForge', description: 'Check for missing or misconfigured security headers (HSTS, CSP, X-Frame-Options, etc.)', enabled: true, category: 'scanner', builtIn: true },
  { id: 'jwt-analyzer', name: 'JWT Analyzer', version: '1.2.0', author: 'HexForge', description: 'Decode, analyze, and test JSON Web Tokens for alg:none, key confusion, and weak signing', enabled: true, category: 'scanner', builtIn: true },
  { id: 'xsstrike-engine', name: 'XSStrike Engine', version: '3.0.0', author: 'HexForge (port)', description: 'Ported from XSStrike: intelligent XSS scanning with WAF detection, fuzzing, and encoding', enabled: true, category: 'scanner', builtIn: true },
  { id: 'ssrf-scanner', name: 'SSRF Detector', version: '1.0.0', author: 'HexForge', description: 'Server-Side Request Forgery detection with cloud metadata, internal IP, and protocol testing', enabled: true, category: 'scanner', builtIn: true },
  { id: 'xxe-scanner', name: 'XXE Detector', version: '1.0.0', author: 'HexForge', description: 'XML External Entity injection testing with OOB exfiltration and blind XXE payloads', enabled: true, category: 'scanner', builtIn: true },
  { id: 'encoder-suite', name: 'Encoder Suite', version: '2.0.0', author: 'HexForge', description: '22 encoding/decoding operations with smart decode chain and hash functions', enabled: true, category: 'encoder', builtIn: true },
  { id: 'payload-lib', name: 'Payload Library', version: '2.0.0', author: 'HexForge', description: '30,000+ payloads from PayloadsAllTheThings, SecLists, and XSStrike with categorization', enabled: true, category: 'utility', builtIn: true },
  { id: 'dom-analyzer', name: 'DOM Analyzer', version: '1.0.0', author: 'HexForge', description: 'Client-side DOM XSS source/sink analysis with dangerous pattern detection', enabled: true, category: 'scanner', builtIn: true },
  { id: 'report-gen', name: 'Report Generator', version: '1.5.0', author: 'HexForge', description: 'Generate HTML, JSON, and CSV vulnerability reports with customizable templates', enabled: true, category: 'reporting', builtIn: true },
  { id: 'clickjack-tester', name: 'Clickjacking Tester', version: '1.0.0', author: 'HexForge', description: 'Test for clickjacking vulnerabilities by checking X-Frame-Options and CSP frame-ancestors', enabled: true, category: 'utility', builtIn: true },
  { id: 'match-replace', name: 'Match & Replace', version: '1.0.0', author: 'HexForge', description: 'Automatic request/response modification rules with regex support', enabled: true, category: 'utility', builtIn: true },
]

const CATEGORY_META: Record<string, { icon: React.ElementType; color: string }> = {
  scanner: { icon: Scan, color: 'text-blue-400 bg-blue-500/10' },
  encoder: { icon: Binary, color: 'text-green-400 bg-green-500/10' },
  utility: { icon: Wrench, color: 'text-orange-400 bg-orange-500/10' },
  reporting: { icon: FileText, color: 'text-purple-400 bg-purple-500/10' },
}

const SCRIPT_STORAGE_KEY = 'hexforge-custom-scripts'

function loadScripts(): CustomScript[] {
  try {
    const raw = localStorage.getItem(SCRIPT_STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveScripts(scripts: CustomScript[]) {
  localStorage.setItem(SCRIPT_STORAGE_KEY, JSON.stringify(scripts))
}

export function Extensions() {
  const [extensions, setExtensions] = useState<Extension[]>(BUILT_IN_EXTENSIONS)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedExt, setSelectedExt] = useState<Extension | null>(null)
  const [filterCategory, setFilterCategory] = useState<string>('all')
  const [tab, setTab] = useState<'modules' | 'scripts'>('modules')
  const [scripts, setScripts] = useState<CustomScript[]>(loadScripts)
  const [selectedScript, setSelectedScript] = useState<CustomScript | null>(null)
  const [scriptOutput, setScriptOutput] = useState('')

  const toggleExtension = (id: string) => {
    setExtensions(extensions.map((ext) => ext.id === id ? { ...ext, enabled: !ext.enabled } : ext))
  }

  const filtered = extensions.filter((ext) => {
    if (filterCategory !== 'all' && ext.category !== filterCategory) return false
    if (searchQuery && !ext.name.toLowerCase().includes(searchQuery.toLowerCase()) && !ext.description.toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  })

  const categories = ['all', 'scanner', 'encoder', 'utility', 'reporting']

  const addScript = () => {
    const script: CustomScript = {
      id: Date.now().toString(),
      name: `Script ${scripts.length + 1}`,
      code: '// Transform function\n// Input: { url, method, headers, body }\n// Return: modified object\nfunction transform(request) {\n  return request;\n}',
      enabled: false,
      type: 'request',
    }
    const updated = [...scripts, script]
    setScripts(updated)
    saveScripts(updated)
    setSelectedScript(script)
  }

  const updateScript = (id: string, patch: Partial<CustomScript>) => {
    const updated = scripts.map(s => s.id === id ? { ...s, ...patch } : s)
    setScripts(updated)
    saveScripts(updated)
    if (selectedScript?.id === id) setSelectedScript({ ...selectedScript, ...patch })
  }

  const removeScript = (id: string) => {
    const updated = scripts.filter(s => s.id !== id)
    setScripts(updated)
    saveScripts(updated)
    if (selectedScript?.id === id) setSelectedScript(null)
  }

  const testScript = () => {
    if (!selectedScript) return
    try {
      const fn = new Function('request', selectedScript.code + '\nreturn transform(request);')
      const result = fn({ url: 'https://example.com/test', method: 'GET', headers: { 'User-Agent': 'HexForge/1.0' }, body: '' })
      setScriptOutput(JSON.stringify(result, null, 2))
    } catch (e) {
      setScriptOutput(`Error: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Puzzle size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Extensions</h1>
        <span className="text-2xs text-text-muted">{extensions.filter((e) => e.enabled).length}/{extensions.length} enabled</span>
        <div className="flex border border-border rounded-md overflow-hidden ml-4">
          <button onClick={() => setTab('modules')} className={cn('px-3 py-1 text-xs font-medium', tab === 'modules' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
            <Package size={12} className="inline mr-1" /> Modules
          </button>
          <button onClick={() => setTab('scripts')} className={cn('px-3 py-1 text-xs font-medium', tab === 'scripts' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
            <Code size={12} className="inline mr-1" /> Custom Scripts
          </button>
        </div>
      </div>

      {tab === 'modules' ? (
        <div className="flex-1 flex overflow-hidden">
          <div className="w-96 border-r border-border flex flex-col">
            <div className="p-2 border-b border-border space-y-2">
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search extensions..."
                  className="w-full pl-7 pr-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
              </div>
              <div className="flex gap-1 flex-wrap">
                {categories.map((cat) => {
                  const meta = CATEGORY_META[cat]
                  return (
                    <button key={cat} onClick={() => setFilterCategory(cat)}
                      className={cn('px-2 py-0.5 text-2xs rounded capitalize flex items-center gap-1',
                        filterCategory === cat ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
                      {meta && <meta.icon size={10} />}
                      {cat} {cat !== 'all' && <span className="opacity-60">({extensions.filter(e => e.category === cat).length})</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {filtered.map((ext) => {
                const meta = CATEGORY_META[ext.category]
                return (
                  <button key={ext.id} onClick={() => setSelectedExt(ext)}
                    className={cn('w-full text-left p-3 border-b border-border hover:bg-surface-1 transition-colors',
                      selectedExt?.id === ext.id && 'bg-accent-muted')}>
                    <div className="flex items-center gap-2 mb-1">
                      {meta && <meta.icon size={14} className={ext.enabled ? 'text-accent' : 'text-text-muted'} />}
                      <span className="text-xs font-medium text-text-primary flex-1">{ext.name}</span>
                      <span className={cn('w-2 h-2 rounded-full', ext.enabled ? 'bg-green-500' : 'bg-text-muted')} />
                      <span className="text-2xs text-text-muted">v{ext.version}</span>
                    </div>
                    <div className="text-2xs text-text-muted line-clamp-2 ml-5">{ext.description}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {selectedExt ? (
              <div className="max-w-2xl space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2">
                      {selectedExt.name}
                      {selectedExt.enabled && <span className="px-1.5 py-0.5 bg-green-500/10 text-green-400 rounded text-2xs">Active</span>}
                      {selectedExt.builtIn && <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 rounded text-2xs">Built-in</span>}
                    </h2>
                    <div className="text-xs text-text-muted mt-1">v{selectedExt.version} by {selectedExt.author}</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => toggleExtension(selectedExt.id)}
                      className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors border',
                        selectedExt.enabled
                          ? 'border-orange-500/30 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20'
                          : 'border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20')}>
                      {selectedExt.enabled ? <><PowerOff size={12} /> Disable</> : <><Power size={12} /> Enable</>}
                    </button>
                  </div>
                </div>
                <div className="bg-surface-1 border border-border rounded-lg p-4">
                  <h3 className="text-xs font-semibold text-text-primary mb-2">Description</h3>
                  <p className="text-xs text-text-secondary">{selectedExt.description}</p>
                </div>
                <div className="bg-surface-1 border border-border rounded-lg p-4">
                  <h3 className="text-xs font-semibold text-text-primary mb-2">Details</h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div><span className="text-text-muted">Category</span><div className="text-text-primary capitalize mt-0.5">{selectedExt.category}</div></div>
                    <div><span className="text-text-muted">Version</span><div className="text-text-primary mt-0.5">{selectedExt.version}</div></div>
                    <div><span className="text-text-muted">Author</span><div className="text-text-primary mt-0.5">{selectedExt.author}</div></div>
                    <div><span className="text-text-muted">Type</span><div className="text-text-primary mt-0.5">{selectedExt.builtIn ? 'Built-in Module' : 'User Extension'}</div></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">Select a module to view details</div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          <div className="w-72 border-r border-border flex flex-col">
            <div className="p-2 border-b border-border">
              <button onClick={addScript} className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium">
                <Code size={12} /> New Script
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {scripts.length === 0 ? (
                <div className="p-4 text-center text-xs text-text-muted">No custom scripts. Create one to transform requests or responses.</div>
              ) : scripts.map(s => (
                <button key={s.id} onClick={() => setSelectedScript(s)}
                  className={cn('w-full text-left p-3 border-b border-border hover:bg-surface-1 transition-colors',
                    selectedScript?.id === s.id && 'bg-accent-muted')}>
                  <div className="flex items-center gap-2">
                    <Code size={12} className={s.enabled ? 'text-accent' : 'text-text-muted'} />
                    <span className="text-xs font-medium text-text-primary flex-1">{s.name}</span>
                    <span className={cn('px-1 py-0.5 rounded text-2xs', s.type === 'request' ? 'bg-blue-500/10 text-blue-400' : 'bg-green-500/10 text-green-400')}>{s.type}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 flex flex-col overflow-hidden p-4">
            {selectedScript ? (
              <div className="flex-1 flex flex-col space-y-3">
                <div className="flex items-center gap-3">
                  <input value={selectedScript.name} onChange={(e) => updateScript(selectedScript.id, { name: e.target.value })}
                    className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-sm font-medium text-text-primary focus:outline-none focus:border-accent" />
                  <select value={selectedScript.type} onChange={(e) => updateScript(selectedScript.id, { type: e.target.value as any })}
                    className="px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent">
                    <option value="request">Request Transform</option>
                    <option value="response">Response Transform</option>
                    <option value="transform">Generic Transform</option>
                  </select>
                  <button onClick={() => updateScript(selectedScript.id, { enabled: !selectedScript.enabled })}
                    className={cn('px-3 py-1.5 rounded-md text-xs font-medium border',
                      selectedScript.enabled ? 'border-green-500/30 bg-green-500/10 text-green-400' : 'border-border bg-surface-2 text-text-muted')}>
                    {selectedScript.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button onClick={testScript} className="flex items-center gap-1 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium">
                    <Play size={12} /> Test
                  </button>
                  <button onClick={() => removeScript(selectedScript.id)} className="p-1.5 text-red-400 hover:bg-red-500/10 rounded">
                    <Trash2 size={14} />
                  </button>
                </div>
                <textarea
                  value={selectedScript.code}
                  onChange={(e) => updateScript(selectedScript.id, { code: e.target.value })}
                  className="flex-1 p-3 bg-surface-1 border border-border rounded-md font-mono text-xs text-text-primary resize-none focus:outline-none focus:border-accent"
                  spellCheck={false}
                />
                {scriptOutput && (
                  <div>
                    <label className="text-2xs text-text-muted mb-1 block">Test Output</label>
                    <pre className="p-3 bg-surface-1 border border-border rounded-md font-mono text-2xs text-text-secondary max-h-32 overflow-y-auto">{scriptOutput}</pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">Select a script or create a new one</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
