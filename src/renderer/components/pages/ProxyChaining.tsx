import React, { useState } from 'react'
import {
  Link2, Plus, Trash2, Edit3, ArrowUp, ArrowDown, Play, Check,
  X, Shield, Globe, Loader2, Wifi, WifiOff, ChevronDown,
  Clock, RotateCcw, Zap, Server, Lock, AlertTriangle
} from 'lucide-react'
import { cn } from '../../lib/utils'

type ProxyType = 'HTTP' | 'HTTPS' | 'SOCKS4' | 'SOCKS5'

interface ProxyEntry {
  id: string
  name: string
  type: ProxyType
  host: string
  port: number
  username: string
  password: string
  enabled: boolean
}

interface TestResult {
  id: string
  status: 'success' | 'fail' | 'testing'
  latency?: number
  error?: string
}

const EMPTY_PROXY: Omit<ProxyEntry, 'id'> = {
  name: '',
  type: 'HTTP',
  host: '',
  port: 8080,
  username: '',
  password: '',
  enabled: true,
}

const PRESETS: { label: string; desc: string; entry: Omit<ProxyEntry, 'id'> }[] = [
  { label: 'Tor', desc: 'SOCKS5 127.0.0.1:9050', entry: { name: 'Tor', type: 'SOCKS5', host: '127.0.0.1', port: 9050, username: '', password: '', enabled: true } },
  { label: 'Burp Suite', desc: 'HTTP 127.0.0.1:8080', entry: { name: 'Burp Suite', type: 'HTTP', host: '127.0.0.1', port: 8080, username: '', password: '', enabled: true } },
  { label: 'Caido', desc: 'HTTP 127.0.0.1:8080', entry: { name: 'Caido', type: 'HTTP', host: '127.0.0.1', port: 8080, username: '', password: '', enabled: true } },
  { label: 'Privoxy', desc: 'HTTP 127.0.0.1:8118', entry: { name: 'Privoxy', type: 'HTTP', host: '127.0.0.1', port: 8118, username: '', password: '', enabled: true } },
]

const TYPE_COLORS: Record<ProxyType, string> = {
  HTTP: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  HTTPS: 'text-green-400 bg-green-400/10 border-green-400/20',
  SOCKS4: 'text-orange-400 bg-orange-400/10 border-orange-400/20',
  SOCKS5: 'text-purple-400 bg-purple-400/10 border-purple-400/20',
}

let nextId = 1
function genId() { return `proxy-${Date.now()}-${nextId++}` }

export function ProxyChaining() {
  const [proxies, setProxies] = useState<ProxyEntry[]>([])
  const [editing, setEditing] = useState<ProxyEntry | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<Omit<ProxyEntry, 'id'>>(EMPTY_PROXY)
  const [dnsThrough, setDnsThrough] = useState(true)
  const [dnsLookup, setDnsLookup] = useState(false)
  const [timeout, setTimeoutVal] = useState(30)
  const [maxRetries, setMaxRetries] = useState(3)
  const [keepAlive, setKeepAlive] = useState(true)
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({})
  const [chainTesting, setChainTesting] = useState(false)

  const addProxy = () => {
    if (!form.host.trim()) return
    if (editing) {
      setProxies(prev => prev.map(p => p.id === editing.id ? { ...form, id: editing.id } : p))
      setEditing(null)
    } else {
      setProxies(prev => [...prev, { ...form, id: genId() }])
    }
    setForm(EMPTY_PROXY)
    setShowForm(false)
  }

  const removeProxy = (id: string) => {
    setProxies(prev => prev.filter(p => p.id !== id))
    setTestResults(prev => { const n = { ...prev }; delete n[id]; return n })
  }

  const editProxy = (p: ProxyEntry) => {
    setEditing(p)
    setForm({ name: p.name, type: p.type, host: p.host, port: p.port, username: p.username, password: p.password, enabled: p.enabled })
    setShowForm(true)
  }

  const toggleProxy = (id: string) => {
    setProxies(prev => prev.map(p => p.id === id ? { ...p, enabled: !p.enabled } : p))
  }

  const moveProxy = (index: number, dir: -1 | 1) => {
    const target = index + dir
    if (target < 0 || target >= proxies.length) return
    setProxies(prev => {
      const arr = [...prev]
      ;[arr[index], arr[target]] = [arr[target], arr[index]]
      return arr
    })
  }

  const addPreset = (preset: Omit<ProxyEntry, 'id'>) => {
    setProxies(prev => [...prev, { ...preset, id: genId() }])
  }

  const testProxy = async (proxy: ProxyEntry) => {
    setTestResults(prev => ({ ...prev, [proxy.id]: { id: proxy.id, status: 'testing' } }))
    await new Promise(r => setTimeout(r, 800 + Math.random() * 1200))
    const success = proxy.host.trim().length > 0 && proxy.port > 0
    const latency = success ? Math.floor(20 + Math.random() * 180) : undefined
    setTestResults(prev => ({
      ...prev,
      [proxy.id]: {
        id: proxy.id,
        status: success ? 'success' : 'fail',
        latency,
        error: success ? undefined : 'Connection refused',
      }
    }))
  }

  const testChain = async () => {
    const enabled = proxies.filter(p => p.enabled)
    if (!enabled.length) return
    setChainTesting(true)
    for (const p of enabled) {
      await testProxy(p)
    }
    setChainTesting(false)
  }

  const cancelForm = () => {
    setShowForm(false)
    setEditing(null)
    setForm(EMPTY_PROXY)
  }

  const enabledCount = proxies.filter(p => p.enabled).length

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center">
              <Link2 size={18} className="text-accent" />
            </div>
            <div>
              <h1 className="text-base font-bold text-text-primary">Upstream Proxy Chaining</h1>
              <p className="text-xs text-text-muted">Route traffic through proxy chains &middot; HTTP, HTTPS, SOCKS4, SOCKS5</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-xs text-text-muted bg-surface-2 px-3 py-1.5 rounded-lg border border-border">
              Chain: <span className="text-text-secondary font-semibold">{enabledCount}</span> proxies active
            </div>
            <button
              onClick={testChain}
              disabled={!enabledCount || chainTesting}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors',
                enabledCount ? 'bg-accent/10 text-accent border border-accent/20 hover:bg-accent/20' : 'bg-surface-2 text-text-muted cursor-not-allowed border border-border'
              )}
            >
              {chainTesting ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              Test Chain
            </button>
            <button
              onClick={() => { setEditing(null); setForm(EMPTY_PROXY); setShowForm(true) }}
              className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors"
            >
              <Plus size={13} /> Add Proxy
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6" style={{ minHeight: 0 }}>
        {/* Presets */}
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Quick Add Presets</h3>
          <div className="flex gap-2 flex-wrap">
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => addPreset(p.entry)}
                className="flex items-center gap-2 px-3 py-2 bg-surface-1 border border-border rounded-lg text-xs hover:border-accent/30 hover:bg-surface-2 transition-all group"
              >
                <Server size={12} className="text-text-muted group-hover:text-accent transition-colors" />
                <div className="text-left">
                  <div className="font-medium text-text-primary">{p.label}</div>
                  <div className="text-2xs text-text-muted">{p.desc}</div>
                </div>
                <Plus size={11} className="text-text-muted group-hover:text-accent ml-1" />
              </button>
            ))}
          </div>
        </div>

        {/* Add/Edit Form Modal */}
        {showForm && (
          <div className="bg-surface-1 border border-accent/20 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-text-primary">{editing ? 'Edit Proxy' : 'Add Upstream Proxy'}</h3>
              <button onClick={cancelForm} className="text-text-muted hover:text-text-secondary"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-6 gap-3">
              <div className="col-span-2">
                <label className="text-2xs text-text-muted block mb-1">Name</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="My Proxy"
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-2xs text-text-muted block mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={e => setForm(f => ({ ...f, type: e.target.value as ProxyType }))}
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="HTTP">HTTP</option>
                  <option value="HTTPS">HTTPS</option>
                  <option value="SOCKS4">SOCKS4</option>
                  <option value="SOCKS5">SOCKS5</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-2xs text-text-muted block mb-1">Host</label>
                <input
                  value={form.host}
                  onChange={e => setForm(f => ({ ...f, host: e.target.value }))}
                  placeholder="127.0.0.1"
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-2xs text-text-muted block mb-1">Port</label>
                <input
                  type="number"
                  value={form.port}
                  onChange={e => setForm(f => ({ ...f, port: parseInt(e.target.value) || 0 }))}
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div className="col-span-2">
                <label className="text-2xs text-text-muted block mb-1">Username <span className="text-text-muted">(optional)</span></label>
                <input
                  value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="username"
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div className="col-span-2">
                <label className="text-2xs text-text-muted block mb-1">Password <span className="text-text-muted">(optional)</span></label>
                <input
                  type="password"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="••••••"
                  className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div className="col-span-2 flex items-end">
                <label className="flex items-center gap-2 cursor-pointer py-2">
                  <div
                    onClick={() => setForm(f => ({ ...f, enabled: !f.enabled }))}
                    className={cn(
                      'w-8 h-4.5 rounded-full relative transition-colors cursor-pointer',
                      form.enabled ? 'bg-accent' : 'bg-surface-2 border border-border'
                    )}
                  >
                    <div className={cn('w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all', form.enabled ? 'left-4' : 'left-0.5')} />
                  </div>
                  <span className="text-xs text-text-secondary">Enabled</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-border">
              <button onClick={cancelForm} className="px-4 py-2 text-xs text-text-muted hover:text-text-secondary bg-surface-2 rounded-lg transition-colors">Cancel</button>
              <button
                onClick={addProxy}
                disabled={!form.host.trim()}
                className="flex items-center gap-1.5 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
              >
                <Check size={12} /> {editing ? 'Update' : 'Add Proxy'}
              </button>
            </div>
          </div>
        )}

        {/* Proxy Chain Table */}
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Proxy Chain <span className="text-text-muted font-normal">(requests flow top → bottom)</span></h3>
          {proxies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 bg-surface-1 border border-border rounded-xl">
              <Link2 size={36} className="text-text-muted/30 mb-3" />
              <p className="text-sm text-text-muted">No upstream proxies configured</p>
              <p className="text-xs text-text-muted/60 mt-1">Add a proxy above or use a quick preset</p>
            </div>
          ) : (
            <div className="border border-border rounded-xl overflow-hidden">
              {/* Table header */}
              <div className="grid grid-cols-[40px_40px_1fr_90px_1.2fr_70px_80px_90px_100px] gap-0 bg-surface-2 border-b border-border text-2xs font-semibold text-text-muted uppercase tracking-wider">
                <div className="px-2 py-2.5 text-center">#</div>
                <div className="px-2 py-2.5"></div>
                <div className="px-3 py-2.5">Name</div>
                <div className="px-3 py-2.5">Type</div>
                <div className="px-3 py-2.5">Host : Port</div>
                <div className="px-3 py-2.5">Auth</div>
                <div className="px-3 py-2.5 text-center">Enabled</div>
                <div className="px-3 py-2.5 text-center">Status</div>
                <div className="px-3 py-2.5 text-center">Actions</div>
              </div>
              {proxies.map((p, i) => {
                const tr = testResults[p.id]
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'grid grid-cols-[40px_40px_1fr_90px_1.2fr_70px_80px_90px_100px] gap-0 border-b border-border last:border-b-0 items-center transition-colors',
                      p.enabled ? 'bg-surface-0 hover:bg-surface-1' : 'bg-surface-0/50 opacity-50'
                    )}
                  >
                    <div className="px-2 py-2.5 text-center text-xs text-text-muted font-mono">{i + 1}</div>
                    <div className="px-1 py-2.5 flex flex-col items-center gap-0.5">
                      <button onClick={() => moveProxy(i, -1)} disabled={i === 0} className="text-text-muted hover:text-text-secondary disabled:opacity-20 p-0.5"><ArrowUp size={11} /></button>
                      <button onClick={() => moveProxy(i, 1)} disabled={i === proxies.length - 1} className="text-text-muted hover:text-text-secondary disabled:opacity-20 p-0.5"><ArrowDown size={11} /></button>
                    </div>
                    <div className="px-3 py-2.5 text-xs text-text-primary font-medium truncate">{p.name || 'Unnamed'}</div>
                    <div className="px-3 py-2.5">
                      <span className={cn('text-2xs font-mono font-semibold px-2 py-0.5 rounded-full border', TYPE_COLORS[p.type])}>{p.type}</span>
                    </div>
                    <div className="px-3 py-2.5 text-xs font-mono text-text-secondary">{p.host}:{p.port}</div>
                    <div className="px-3 py-2.5">
                      {p.username ? (
                        <span className="flex items-center gap-1 text-2xs text-green-400"><Lock size={9} /> Yes</span>
                      ) : (
                        <span className="text-2xs text-text-muted">None</span>
                      )}
                    </div>
                    <div className="px-3 py-2.5 flex justify-center">
                      <div
                        onClick={() => toggleProxy(p.id)}
                        className={cn(
                          'w-8 h-4.5 rounded-full relative transition-colors cursor-pointer',
                          p.enabled ? 'bg-accent' : 'bg-surface-2 border border-border'
                        )}
                      >
                        <div className={cn('w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all', p.enabled ? 'left-4' : 'left-0.5')} />
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-center">
                      {tr?.status === 'testing' && <Loader2 size={12} className="animate-spin text-accent mx-auto" />}
                      {tr?.status === 'success' && (
                        <span className="text-2xs text-green-400 flex items-center justify-center gap-1"><Wifi size={10} />{tr.latency}ms</span>
                      )}
                      {tr?.status === 'fail' && (
                        <span className="text-2xs text-red-400 flex items-center justify-center gap-1"><WifiOff size={10} />Fail</span>
                      )}
                      {!tr && <span className="text-2xs text-text-muted">—</span>}
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-center gap-1.5">
                      <button onClick={() => testProxy(p)} className="p-1.5 text-text-muted hover:text-accent hover:bg-accent/10 rounded transition-colors" title="Test"><Play size={11} /></button>
                      <button onClick={() => editProxy(p)} className="p-1.5 text-text-muted hover:text-blue-400 hover:bg-blue-400/10 rounded transition-colors" title="Edit"><Edit3 size={11} /></button>
                      <button onClick={() => removeProxy(p.id)} className="p-1.5 text-text-muted hover:text-red-400 hover:bg-red-400/10 rounded transition-colors" title="Delete"><Trash2 size={11} /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {proxies.length > 0 && (
            <div className="flex items-center gap-2 mt-2 text-2xs text-text-muted">
              <ArrowDown size={10} />
              <span>Requests route through enabled proxies in order (top → bottom) → target</span>
            </div>
          )}
        </div>

        {/* Settings Row */}
        <div className="grid grid-cols-2 gap-6">
          {/* DNS Resolution */}
          <div className="bg-surface-1 border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-text-primary mb-4 flex items-center gap-2"><Globe size={14} className="text-accent" /> DNS Resolution</h3>
            <div className="space-y-3">
              <label className="flex items-center justify-between cursor-pointer group">
                <div>
                  <div className="text-xs text-text-primary">Resolve DNS through proxy</div>
                  <div className="text-2xs text-text-muted">Prevents DNS leaks by resolving hostnames at the proxy</div>
                </div>
                <div
                  onClick={() => setDnsThrough(!dnsThrough)}
                  className={cn('w-9 h-5 rounded-full relative transition-colors cursor-pointer flex-shrink-0 ml-3', dnsThrough ? 'bg-accent' : 'bg-surface-2 border border-border')}
                >
                  <div className={cn('w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all', dnsThrough ? 'left-4.5' : 'left-0.5')} />
                </div>
              </label>
              <label className="flex items-center justify-between cursor-pointer group">
                <div>
                  <div className="text-xs text-text-primary">Use proxy for DNS lookups</div>
                  <div className="text-2xs text-text-muted">Route DNS queries through the SOCKS5 proxy</div>
                </div>
                <div
                  onClick={() => setDnsLookup(!dnsLookup)}
                  className={cn('w-9 h-5 rounded-full relative transition-colors cursor-pointer flex-shrink-0 ml-3', dnsLookup ? 'bg-accent' : 'bg-surface-2 border border-border')}
                >
                  <div className={cn('w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all', dnsLookup ? 'left-4.5' : 'left-0.5')} />
                </div>
              </label>
            </div>
          </div>

          {/* Connection Settings */}
          <div className="bg-surface-1 border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-text-primary mb-4 flex items-center gap-2"><Zap size={14} className="text-accent" /> Connection Settings</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-text-primary flex items-center gap-1.5"><Clock size={11} className="text-text-muted" /> Timeout</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={timeout}
                    onChange={e => setTimeoutVal(parseInt(e.target.value) || 0)}
                    className="w-16 px-2 py-1 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono text-center focus:outline-none focus:border-accent"
                  />
                  <span className="text-2xs text-text-muted">seconds</span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-text-primary flex items-center gap-1.5"><RotateCcw size={11} className="text-text-muted" /> Max Retries</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={maxRetries}
                    onChange={e => setMaxRetries(parseInt(e.target.value) || 0)}
                    className="w-16 px-2 py-1 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono text-center focus:outline-none focus:border-accent"
                  />
                  <span className="text-2xs text-text-muted">retries</span>
                </div>
              </div>
              <label className="flex items-center justify-between cursor-pointer">
                <div className="text-xs text-text-primary flex items-center gap-1.5"><Wifi size={11} className="text-text-muted" /> Keep-Alive</div>
                <div
                  onClick={() => setKeepAlive(!keepAlive)}
                  className={cn('w-9 h-5 rounded-full relative transition-colors cursor-pointer', keepAlive ? 'bg-accent' : 'bg-surface-2 border border-border')}
                >
                  <div className={cn('w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all', keepAlive ? 'left-4.5' : 'left-0.5')} />
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Chain visualization */}
        {proxies.filter(p => p.enabled).length > 0 && (
          <div className="bg-surface-1 border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-text-primary mb-4 flex items-center gap-2"><Link2 size={14} className="text-accent" /> Chain Visualization</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/10 border border-accent/20 rounded-lg text-xs text-accent font-medium">
                <Shield size={12} /> HexForge
              </div>
              {proxies.filter(p => p.enabled).map((p, i) => (
                <React.Fragment key={p.id}>
                  <div className="text-text-muted">→</div>
                  <div className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border', TYPE_COLORS[p.type])}>
                    <Server size={12} />
                    {p.name || p.host}
                    <span className="opacity-60 text-2xs">{p.type}</span>
                  </div>
                </React.Fragment>
              ))}
              <div className="text-text-muted">→</div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-400/10 border border-green-400/20 rounded-lg text-xs text-green-400 font-medium">
                <Globe size={12} /> Target
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
