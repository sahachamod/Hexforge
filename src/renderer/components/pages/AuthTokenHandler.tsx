import React, { useState, useMemo } from 'react'
import {
  KeyRound, Plus, Trash2, Eye, EyeOff, Copy, Check, Edit3, Save,
  Shield, Cookie, RefreshCw, Zap, ChevronDown, ChevronRight,
  Lock, Unlock, AlertTriangle, CheckCircle2, XCircle, Clock,
  Globe, Settings, ArrowRight, X, Search, Filter
} from 'lucide-react'
import { cn } from '../../lib/utils'

type TabId = 'store' | 'jwt' | 'oauth' | 'inject' | 'cookies' | 'csrf'
type TokenType = 'JWT' | 'Bearer' | 'API Key' | 'OAuth' | 'CSRF' | 'Cookie' | 'Custom'

interface StoredToken {
  id: string
  name: string
  type: TokenType
  value: string
  domain: string
  expiry: string
  autoRefresh: boolean
  notes: string
}

interface InjectRule {
  id: string
  enabled: boolean
  pattern: string
  tokenId: string
  location: 'Authorization' | 'Cookie' | 'Query' | 'Custom Header'
  headerName: string
  template: string
}

interface CookieEntry {
  id: string
  name: string
  value: string
  domain: string
  path: string
  expires: string
  httpOnly: boolean
  secure: boolean
  sameSite: 'Strict' | 'Lax' | 'None'
}

interface CsrfRule {
  id: string
  enabled: boolean
  name: string
  extractFrom: 'header' | 'body' | 'cookie' | 'meta'
  extractPattern: string
  injectAs: 'header' | 'body' | 'query'
  injectName: string
  domainPattern: string
}

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: 'store', label: 'Token Store', icon: KeyRound },
  { id: 'jwt', label: 'JWT Analyzer', icon: Shield },
  { id: 'oauth', label: 'OAuth2 Flow', icon: Lock },
  { id: 'inject', label: 'Auto-Inject', icon: Zap },
  { id: 'cookies', label: 'Cookie Jar', icon: Cookie },
  { id: 'csrf', label: 'CSRF Handler', icon: RefreshCw },
]

const TOKEN_TYPES: TokenType[] = ['JWT', 'Bearer', 'API Key', 'OAuth', 'CSRF', 'Cookie', 'Custom']

function uid() { return Math.random().toString(36).slice(2, 10) }

function decodeBase64Url(s: string): string {
  try {
    const padded = s.replace(/-/g, '+').replace(/_/g, '/') + '=='.slice(0, (4 - s.length % 4) % 4)
    return atob(padded)
  } catch { return '' }
}

function parseJwt(token: string): { header: any; payload: any; signature: string; valid: boolean } | null {
  const parts = token.trim().split('.')
  if (parts.length !== 3) return null
  try {
    const header = JSON.parse(decodeBase64Url(parts[0]))
    const payload = JSON.parse(decodeBase64Url(parts[1]))
    return { header, payload, signature: parts[2], valid: true }
  } catch { return null }
}

function formatTs(ts: number): string {
  try { return new Date(ts * 1000).toLocaleString() } catch { return String(ts) }
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200) }}
      className="p-1 text-text-muted hover:text-accent transition-colors"
      title="Copy"
    >
      {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
    </button>
  )
}

function InputField({ label, value, onChange, placeholder, type = 'text', mono = false, className = '' }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; mono?: boolean; className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-2xs text-text-muted mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn('w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent transition-colors', mono && 'font-mono')}
      />
    </div>
  )
}

function SelectField({ label, value, onChange, options, className = '' }: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-2xs text-text-muted mb-1">{label}</label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent transition-colors"
      >
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

// ─── Token Store Tab ─────────────────
function TokenStoreTab() {
  const [tokens, setTokens] = useState<StoredToken[]>([
    { id: uid(), name: 'Dev API Key', type: 'API Key', value: 'sk-proj-abc123def456...', domain: '*.example.com', expiry: '', autoRefresh: false, notes: 'Development' },
  ])
  const [showAdd, setShowAdd] = useState(false)
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<Omit<StoredToken, 'id'>>({ name: '', type: 'Bearer', value: '', domain: '', expiry: '', autoRefresh: false, notes: '' })

  const filtered = useMemo(() => {
    if (!search) return tokens
    const q = search.toLowerCase()
    return tokens.filter(t => t.name.toLowerCase().includes(q) || t.domain.toLowerCase().includes(q) || t.type.toLowerCase().includes(q))
  }, [tokens, search])

  const addToken = () => {
    if (!form.name || !form.value) return
    setTokens(prev => [...prev, { ...form, id: uid() }])
    setForm({ name: '', type: 'Bearer', value: '', domain: '', expiry: '', autoRefresh: false, notes: '' })
    setShowAdd(false)
  }

  const toggleReveal = (id: string) => setRevealed(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const removeToken = (id: string) => setTokens(prev => prev.filter(t => t.id !== id))
  const toggleRefresh = (id: string) => setTokens(prev => prev.map(t => t.id === id ? { ...t, autoRefresh: !t.autoRefresh } : t))

  const maskValue = (val: string) => val.length > 12 ? val.slice(0, 6) + '•'.repeat(Math.min(val.length - 10, 20)) + val.slice(-4) : '•'.repeat(val.length)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg px-3">
          <Search size={13} className="text-text-muted" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tokens..." className="flex-1 px-2 py-2 bg-transparent text-xs text-text-primary placeholder-text-muted focus:outline-none" />
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
          <Plus size={13} /> Add Token
        </button>
      </div>

      {showAdd && (
        <div className="bg-surface-1 border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">Add Token</h3>
            <button onClick={() => setShowAdd(false)} className="text-text-muted hover:text-text-secondary"><X size={14} /></button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <InputField label="Name" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="e.g. Prod API Key" />
            <SelectField label="Type" value={form.type} onChange={v => setForm(f => ({ ...f, type: v as TokenType }))} options={TOKEN_TYPES} />
            <InputField label="Domain Pattern" value={form.domain} onChange={v => setForm(f => ({ ...f, domain: v }))} placeholder="*.example.com" />
          </div>
          <InputField label="Token Value" value={form.value} onChange={v => setForm(f => ({ ...f, value: v }))} placeholder="Paste token value" mono />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Expiry (optional)" value={form.expiry} onChange={v => setForm(f => ({ ...f, expiry: v }))} placeholder="2025-12-31T23:59:59Z" type="datetime-local" />
            <InputField label="Notes" value={form.notes} onChange={v => setForm(f => ({ ...f, notes: v }))} placeholder="Optional notes" />
          </div>
          <div className="flex justify-end">
            <button onClick={addToken} disabled={!form.name || !form.value} className="flex items-center gap-1.5 px-4 py-2 bg-accent text-white rounded-lg text-xs font-medium disabled:opacity-40 transition-colors">
              <Save size={12} /> Save Token
            </button>
          </div>
        </div>
      )}

      <div className="bg-surface-1 border border-border rounded-xl overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-surface-2 text-text-muted text-left">
              <th className="px-3 py-2.5 font-medium">Name</th>
              <th className="px-3 py-2.5 font-medium">Type</th>
              <th className="px-3 py-2.5 font-medium">Value</th>
              <th className="px-3 py-2.5 font-medium">Domain</th>
              <th className="px-3 py-2.5 font-medium">Expiry</th>
              <th className="px-3 py-2.5 font-medium text-center">Auto</th>
              <th className="px-3 py-2.5 font-medium text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(t => (
              <tr key={t.id} className="border-t border-border hover:bg-surface-0/50 transition-colors">
                <td className="px-3 py-2.5 text-text-primary font-medium">{t.name}</td>
                <td className="px-3 py-2.5">
                  <span className={cn('px-2 py-0.5 rounded-full text-2xs font-medium',
                    t.type === 'JWT' ? 'bg-purple-500/15 text-purple-400' :
                    t.type === 'Bearer' ? 'bg-blue-500/15 text-blue-400' :
                    t.type === 'API Key' ? 'bg-green-500/15 text-green-400' :
                    t.type === 'OAuth' ? 'bg-orange-500/15 text-orange-400' :
                    'bg-surface-2 text-text-muted'
                  )}>{t.type}</span>
                </td>
                <td className="px-3 py-2.5 font-mono text-text-secondary max-w-[200px]">
                  <div className="flex items-center gap-1">
                    <span className="truncate">{revealed.has(t.id) ? t.value : maskValue(t.value)}</span>
                    <button onClick={() => toggleReveal(t.id)} className="p-0.5 text-text-muted hover:text-text-secondary flex-shrink-0">
                      {revealed.has(t.id) ? <EyeOff size={11} /> : <Eye size={11} />}
                    </button>
                    <CopyBtn text={t.value} />
                  </div>
                </td>
                <td className="px-3 py-2.5 text-text-muted font-mono">{t.domain || '—'}</td>
                <td className="px-3 py-2.5 text-text-muted">{t.expiry ? new Date(t.expiry).toLocaleDateString() : '—'}</td>
                <td className="px-3 py-2.5 text-center">
                  <button onClick={() => toggleRefresh(t.id)} className={cn('p-1 rounded transition-colors', t.autoRefresh ? 'text-green-400' : 'text-text-muted hover:text-text-secondary')}>
                    <RefreshCw size={12} className={t.autoRefresh ? 'animate-spin' : ''} style={t.autoRefresh ? { animationDuration: '3s' } : {}} />
                  </button>
                </td>
                <td className="px-3 py-2.5 text-center">
                  <button onClick={() => removeToken(t.id)} className="p-1 text-text-muted hover:text-red-400 transition-colors"><Trash2 size={12} /></button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-text-muted">No tokens stored</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── JWT Analyzer Tab ────────────────
function JwtAnalyzerTab() {
  const [jwt, setJwt] = useState('')
  const [secret, setSecret] = useState('')

  const parsed = useMemo(() => jwt.trim() ? parseJwt(jwt.trim()) : null, [jwt])

  const timeFields = ['exp', 'iat', 'nbf', 'auth_time']

  const expiryInfo = useMemo(() => {
    if (!parsed?.payload?.exp) return null
    const exp = parsed.payload.exp * 1000
    const now = Date.now()
    const diff = exp - now
    if (diff <= 0) return { expired: true, text: 'Expired ' + Math.abs(Math.round(diff / 60000)) + ' min ago' }
    const mins = Math.round(diff / 60000)
    return { expired: false, text: mins > 60 ? Math.round(mins / 60) + 'h ' + (mins % 60) + 'm remaining' : mins + 'm remaining' }
  }, [parsed])

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-2xs text-text-muted mb-1">Paste JWT Token</label>
        <textarea
          value={jwt}
          onChange={e => setJwt(e.target.value)}
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"
          className="w-full px-3 py-2.5 bg-surface-0 border border-border rounded-lg text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent transition-colors resize-none h-20"
        />
      </div>

      {parsed ? (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-surface-1 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-purple-400">Header</h3>
              <CopyBtn text={JSON.stringify(parsed.header, null, 2)} />
            </div>
            <div className="space-y-2">
              {Object.entries(parsed.header).map(([k, v]) => (
                <div key={k} className="flex justify-between text-xs">
                  <span className="text-text-muted">{k}</span>
                  <span className="text-text-primary font-mono">{String(v)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface-1 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-blue-400">Payload</h3>
              <CopyBtn text={JSON.stringify(parsed.payload, null, 2)} />
            </div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {Object.entries(parsed.payload).map(([k, v]) => (
                <div key={k} className="flex justify-between text-xs gap-4">
                  <span className="text-text-muted flex-shrink-0">{k}</span>
                  <span className="text-text-primary font-mono text-right truncate">
                    {timeFields.includes(k) && typeof v === 'number' ? formatTs(v) : typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface-1 border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold text-orange-400 mb-3">Signature</h3>
            <div className="text-xs font-mono text-text-secondary break-all mb-3">{parsed.signature.slice(0, 44)}...</div>
            <div className="flex items-center gap-2 mb-3">
              <input
                value={secret}
                onChange={e => setSecret(e.target.value)}
                placeholder="Enter secret to verify..."
                className="flex-1 px-2 py-1.5 bg-surface-0 border border-border rounded text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
              />
              <button className="px-3 py-1.5 bg-orange-500/15 text-orange-400 rounded text-xs font-medium hover:bg-orange-500/25 transition-colors">Verify</button>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <AlertTriangle size={12} className="text-yellow-400" />
              <span className="text-yellow-400">Signature not verified (client-side only)</span>
            </div>
          </div>

          <div className="bg-surface-1 border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">Token Status</h3>
            {expiryInfo ? (
              <div className={cn('flex items-center gap-2 p-3 rounded-lg border text-xs font-medium',
                expiryInfo.expired ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-green-500/10 border-green-500/20 text-green-400'
              )}>
                {expiryInfo.expired ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
                {expiryInfo.text}
              </div>
            ) : (
              <div className="flex items-center gap-2 p-3 rounded-lg border bg-surface-2 border-border text-xs text-text-muted">
                <Clock size={14} /> No expiry claim (exp) found
              </div>
            )}
            <div className="mt-3 space-y-1.5 text-2xs text-text-muted">
              <div>Algorithm: <span className="text-text-secondary">{parsed.header.alg || 'unknown'}</span></div>
              <div>Type: <span className="text-text-secondary">{parsed.header.typ || 'unknown'}</span></div>
              {parsed.header.kid && <div>Key ID: <span className="text-text-secondary font-mono">{parsed.header.kid}</span></div>}
              {parsed.payload.iss && <div>Issuer: <span className="text-text-secondary">{parsed.payload.iss}</span></div>}
              {parsed.payload.aud && <div>Audience: <span className="text-text-secondary">{typeof parsed.payload.aud === 'string' ? parsed.payload.aud : JSON.stringify(parsed.payload.aud)}</span></div>}
            </div>
          </div>
        </div>
      ) : jwt.trim() ? (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-6 text-center">
          <XCircle size={24} className="text-red-400 mx-auto mb-2" />
          <div className="text-sm text-red-400 font-medium">Invalid JWT Format</div>
          <div className="text-xs text-text-muted mt-1">Token must have 3 base64url-encoded parts separated by dots</div>
        </div>
      ) : null}
    </div>
  )
}

// ─── OAuth2 Flow Tab ─────────────────
function OAuthFlowTab() {
  const [flowType, setFlowType] = useState<'auth_code' | 'client_creds'>('auth_code')
  const [config, setConfig] = useState({
    clientId: '', clientSecret: '', authUrl: '', tokenUrl: '', redirectUri: 'http://localhost:8085/callback',
    scopes: '', refreshToken: '',
  })
  const [result, setResult] = useState<{ accessToken: string; refreshToken: string; expiresIn: string; scope: string; tokenType: string } | null>(null)
  const [loading, setLoading] = useState(false)

  const startFlow = () => {
    setLoading(true)
    setTimeout(() => {
      setResult({
        accessToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6ImF0K2p3dCJ9.' + btoa(JSON.stringify({ sub: 'user1', scope: config.scopes || 'openid profile', exp: Math.floor(Date.now() / 1000) + 3600 })),
        refreshToken: 'rt_' + uid() + uid() + uid(),
        expiresIn: '3600',
        scope: config.scopes || 'openid profile',
        tokenType: 'Bearer',
      })
      setLoading(false)
    }, 1500)
  }

  const up = (k: string, v: string) => setConfig(prev => ({ ...prev, [k]: v }))

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          onClick={() => setFlowType('auth_code')}
          className={cn('px-4 py-2 rounded-lg text-xs font-medium border transition-all',
            flowType === 'auth_code' ? 'bg-accent/10 text-accent border-accent/30' : 'bg-surface-1 text-text-muted border-border hover:border-accent/20'
          )}
        >Authorization Code</button>
        <button
          onClick={() => setFlowType('client_creds')}
          className={cn('px-4 py-2 rounded-lg text-xs font-medium border transition-all',
            flowType === 'client_creds' ? 'bg-accent/10 text-accent border-accent/30' : 'bg-surface-1 text-text-muted border-border hover:border-accent/20'
          )}
        >Client Credentials</button>
      </div>

      <div className="bg-surface-1 border border-border rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-text-primary">
          {flowType === 'auth_code' ? 'Authorization Code Flow' : 'Client Credentials Flow'}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <InputField label="Client ID" value={config.clientId} onChange={v => up('clientId', v)} placeholder="your-client-id" mono />
          <InputField label="Client Secret" value={config.clientSecret} onChange={v => up('clientSecret', v)} placeholder="your-client-secret" mono type="password" />
          {flowType === 'auth_code' && (
            <InputField label="Authorization URL" value={config.authUrl} onChange={v => up('authUrl', v)} placeholder="https://auth.example.com/authorize" mono />
          )}
          <InputField label="Token URL" value={config.tokenUrl} onChange={v => up('tokenUrl', v)} placeholder="https://auth.example.com/token" mono />
          {flowType === 'auth_code' && (
            <InputField label="Redirect URI" value={config.redirectUri} onChange={v => up('redirectUri', v)} placeholder="http://localhost:8085/callback" mono />
          )}
          <InputField label="Scopes" value={config.scopes} onChange={v => up('scopes', v)} placeholder="openid profile email" />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button onClick={startFlow} disabled={loading || !config.clientId || !config.tokenUrl}
            className="flex items-center gap-1.5 px-4 py-2 bg-accent text-white rounded-lg text-xs font-medium hover:bg-accent-hover transition-colors disabled:opacity-40">
            {loading ? <RefreshCw size={12} className="animate-spin" /> : <ArrowRight size={12} />}
            {flowType === 'auth_code' ? 'Start Auth Flow' : 'Request Token'}
          </button>
          {config.refreshToken && (
            <button className="flex items-center gap-1.5 px-3 py-2 bg-orange-500/15 text-orange-400 rounded-lg text-xs font-medium hover:bg-orange-500/25 transition-colors">
              <RefreshCw size={12} /> Refresh Token
            </button>
          )}
        </div>
      </div>

      {result && (
        <div className="bg-surface-1 border border-green-500/20 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-green-400" />
            <h3 className="text-sm font-semibold text-green-400">Token Response</h3>
          </div>
          <div className="space-y-2">
            {[
              { label: 'Access Token', value: result.accessToken },
              { label: 'Refresh Token', value: result.refreshToken },
              { label: 'Expires In', value: result.expiresIn + 's' },
              { label: 'Token Type', value: result.tokenType },
              { label: 'Scope', value: result.scope },
            ].map(r => (
              <div key={r.label} className="flex items-start gap-3 text-xs">
                <span className="text-text-muted w-28 flex-shrink-0 py-0.5">{r.label}</span>
                <div className="flex-1 flex items-center gap-1">
                  <span className="font-mono text-text-secondary break-all">{r.value}</span>
                  <CopyBtn text={r.value} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-surface-1 border border-border rounded-xl p-4">
        <h3 className="text-sm font-semibold text-text-primary mb-2">Refresh Token</h3>
        <div className="flex gap-3">
          <InputField label="Refresh Token" value={config.refreshToken} onChange={v => up('refreshToken', v)} placeholder="Paste refresh token" mono className="flex-1" />
          <div className="flex items-end">
            <button className="px-4 py-2 bg-orange-500/15 text-orange-400 rounded-lg text-xs font-medium hover:bg-orange-500/25 transition-colors" disabled={!config.refreshToken}>
              <RefreshCw size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Auto-Inject Rules Tab ──────────
function InjectRulesTab() {
  const [rules, setRules] = useState<InjectRule[]>([
    { id: uid(), enabled: true, pattern: '*.example.com/*', tokenId: '', location: 'Authorization', headerName: 'Authorization', template: 'Bearer {token}' },
  ])
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState<Omit<InjectRule, 'id'>>({ enabled: true, pattern: '', tokenId: '', location: 'Authorization', headerName: 'Authorization', template: 'Bearer {token}' })

  const addRule = () => {
    if (!form.pattern) return
    setRules(prev => [...prev, { ...form, id: uid() }])
    setForm({ enabled: true, pattern: '', tokenId: '', location: 'Authorization', headerName: 'Authorization', template: 'Bearer {token}' })
    setShowAdd(false)
  }

  const toggleRule = (id: string) => setRules(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r))
  const removeRule = (id: string) => setRules(prev => prev.filter(r => r.id !== id))

  const LOCATIONS = ['Authorization', 'Cookie', 'Query', 'Custom Header'] as const

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Auto-Inject Rules</h3>
          <p className="text-2xs text-text-muted mt-0.5">Automatically inject tokens into matching requests</p>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
          <Plus size={13} /> Add Rule
        </button>
      </div>

      {showAdd && (
        <div className="bg-surface-1 border border-border rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="URL Pattern" value={form.pattern} onChange={v => setForm(f => ({ ...f, pattern: v }))} placeholder="*.example.com/api/*" mono />
            <SelectField label="Inject Location" value={form.location} onChange={v => setForm(f => ({ ...f, location: v as InjectRule['location'] }))} options={[...LOCATIONS]} />
            {form.location === 'Custom Header' && (
              <InputField label="Header Name" value={form.headerName} onChange={v => setForm(f => ({ ...f, headerName: v }))} placeholder="X-Custom-Auth" />
            )}
            <InputField label="Format Template" value={form.template} onChange={v => setForm(f => ({ ...f, template: v }))} placeholder="Bearer {token}" mono />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowAdd(false)} className="px-3 py-1.5 text-xs text-text-muted hover:text-text-secondary">Cancel</button>
            <button onClick={addRule} disabled={!form.pattern} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium disabled:opacity-40">Save Rule</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {rules.map(r => (
          <div key={r.id} className={cn('flex items-center gap-3 p-3 bg-surface-1 border rounded-xl transition-all', r.enabled ? 'border-accent/20' : 'border-border opacity-60')}>
            <button onClick={() => toggleRule(r.id)} className={cn('w-8 h-4 rounded-full relative transition-colors', r.enabled ? 'bg-accent' : 'bg-surface-2')}>
              <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform', r.enabled ? 'left-4' : 'left-0.5')} />
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-accent truncate">{r.pattern}</span>
                <ArrowRight size={10} className="text-text-muted flex-shrink-0" />
                <span className="text-text-secondary flex-shrink-0">{r.location}</span>
              </div>
              <div className="text-2xs text-text-muted font-mono mt-0.5">{r.template}</div>
            </div>
            <button onClick={() => removeRule(r.id)} className="p-1.5 text-text-muted hover:text-red-400 transition-colors"><Trash2 size={12} /></button>
          </div>
        ))}
        {rules.length === 0 && (
          <div className="text-center py-8 text-text-muted text-xs">No auto-inject rules configured</div>
        )}
      </div>
    </div>
  )
}

// ─── Cookie Jar Tab ──────────────────
function CookieJarTab() {
  const [cookies, setCookies] = useState<CookieEntry[]>([
    { id: uid(), name: 'session', value: 'abc123def456', domain: '.example.com', path: '/', expires: '2025-12-31T23:59:59', httpOnly: true, secure: true, sameSite: 'Lax' },
    { id: uid(), name: 'csrf_token', value: 'x9f2k3m4', domain: '.example.com', path: '/', expires: '', httpOnly: false, secure: true, sameSite: 'Strict' },
  ])
  const [showAdd, setShowAdd] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<Omit<CookieEntry, 'id'>>({ name: '', value: '', domain: '', path: '/', expires: '', httpOnly: false, secure: false, sameSite: 'Lax' })

  const filtered = useMemo(() => {
    if (!search) return cookies
    const q = search.toLowerCase()
    return cookies.filter(c => c.name.toLowerCase().includes(q) || c.domain.toLowerCase().includes(q))
  }, [cookies, search])

  const grouped = useMemo(() => {
    const map = new Map<string, CookieEntry[]>()
    for (const c of filtered) {
      const d = c.domain || 'unknown'
      if (!map.has(d)) map.set(d, [])
      map.get(d)!.push(c)
    }
    return map
  }, [filtered])

  const addCookie = () => {
    if (!form.name || !form.domain) return
    setCookies(prev => [...prev, { ...form, id: uid() }])
    setForm({ name: '', value: '', domain: '', path: '/', expires: '', httpOnly: false, secure: false, sameSite: 'Lax' })
    setShowAdd(false)
  }

  const removeCookie = (id: string) => setCookies(prev => prev.filter(c => c.id !== id))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1 flex items-center bg-surface-0 border border-border rounded-lg px-3">
          <Search size={13} className="text-text-muted" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search cookies..." className="flex-1 px-2 py-2 bg-transparent text-xs text-text-primary placeholder-text-muted focus:outline-none" />
        </div>
        <span className="text-2xs text-text-muted">{cookies.length} cookies</span>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
          <Plus size={13} /> Add
        </button>
        <button onClick={() => setCookies([])} className="flex items-center gap-1.5 px-3 py-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg text-xs font-medium transition-colors">
          <Trash2 size={13} /> Clear All
        </button>
      </div>

      {showAdd && (
        <div className="bg-surface-1 border border-border rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <InputField label="Name" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="session_id" />
            <InputField label="Value" value={form.value} onChange={v => setForm(f => ({ ...f, value: v }))} placeholder="abc123" mono />
            <InputField label="Domain" value={form.domain} onChange={v => setForm(f => ({ ...f, domain: v }))} placeholder=".example.com" />
            <InputField label="Path" value={form.path} onChange={v => setForm(f => ({ ...f, path: v }))} placeholder="/" />
            <InputField label="Expires" value={form.expires} onChange={v => setForm(f => ({ ...f, expires: v }))} type="datetime-local" />
            <SelectField label="SameSite" value={form.sameSite} onChange={v => setForm(f => ({ ...f, sameSite: v as CookieEntry['sameSite'] }))} options={['Strict', 'Lax', 'None']} />
          </div>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input type="checkbox" checked={form.httpOnly} onChange={e => setForm(f => ({ ...f, httpOnly: e.target.checked }))} className="accent-accent" /> HttpOnly
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input type="checkbox" checked={form.secure} onChange={e => setForm(f => ({ ...f, secure: e.target.checked }))} className="accent-accent" /> Secure
            </label>
            <div className="flex-1" />
            <button onClick={addCookie} disabled={!form.name || !form.domain} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium disabled:opacity-40">Add Cookie</button>
          </div>
        </div>
      )}

      {[...grouped.entries()].map(([domain, domCookies]) => (
        <div key={domain} className="bg-surface-1 border border-border rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 bg-surface-2">
            <Globe size={12} className="text-accent" />
            <span className="text-xs font-semibold text-text-primary">{domain}</span>
            <span className="text-2xs text-text-muted">({domCookies.length})</span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-text-muted text-left border-b border-border">
                <th className="px-3 py-1.5 font-medium">Name</th>
                <th className="px-3 py-1.5 font-medium">Value</th>
                <th className="px-3 py-1.5 font-medium">Path</th>
                <th className="px-3 py-1.5 font-medium">Expires</th>
                <th className="px-3 py-1.5 font-medium text-center">Flags</th>
                <th className="px-3 py-1.5 font-medium text-center w-10"></th>
              </tr>
            </thead>
            <tbody>
              {domCookies.map(c => (
                <tr key={c.id} className="border-t border-border/50 hover:bg-surface-0/50">
                  <td className="px-3 py-1.5 text-text-primary font-medium">{c.name}</td>
                  <td className="px-3 py-1.5 font-mono text-text-secondary max-w-[180px] truncate">{c.value}</td>
                  <td className="px-3 py-1.5 text-text-muted font-mono">{c.path}</td>
                  <td className="px-3 py-1.5 text-text-muted">{c.expires ? new Date(c.expires).toLocaleDateString() : 'Session'}</td>
                  <td className="px-3 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {c.httpOnly && <span className="px-1.5 py-0.5 bg-purple-500/15 text-purple-400 rounded text-[9px]">HttpOnly</span>}
                      {c.secure && <span className="px-1.5 py-0.5 bg-green-500/15 text-green-400 rounded text-[9px]">Secure</span>}
                      <span className="px-1.5 py-0.5 bg-surface-2 text-text-muted rounded text-[9px]">{c.sameSite}</span>
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <button onClick={() => removeCookie(c.id)} className="p-0.5 text-text-muted hover:text-red-400"><Trash2 size={11} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {grouped.size === 0 && (
        <div className="text-center py-8 text-text-muted text-xs">Cookie jar is empty</div>
      )}
    </div>
  )
}

// ─── CSRF Handler Tab ────────────────
function CsrfHandlerTab() {
  const [rules, setRules] = useState<CsrfRule[]>([
    { id: uid(), enabled: true, name: 'Default CSRF', extractFrom: 'meta', extractPattern: 'meta[name="csrf-token"] content', injectAs: 'header', injectName: 'X-CSRF-Token', domainPattern: '*' },
  ])
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState<Omit<CsrfRule, 'id'>>({
    enabled: true, name: '', extractFrom: 'header', extractPattern: '', injectAs: 'header', injectName: 'X-CSRF-Token', domainPattern: '*'
  })

  const addRule = () => {
    if (!form.name || !form.extractPattern) return
    setRules(prev => [...prev, { ...form, id: uid() }])
    setForm({ enabled: true, name: '', extractFrom: 'header', extractPattern: '', injectAs: 'header', injectName: 'X-CSRF-Token', domainPattern: '*' })
    setShowAdd(false)
  }

  const toggleRule = (id: string) => setRules(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r))
  const removeRule = (id: string) => setRules(prev => prev.filter(r => r.id !== id))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">CSRF Token Handling</h3>
          <p className="text-2xs text-text-muted mt-0.5">Auto-extract CSRF tokens from responses and inject into requests</p>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
          <Plus size={13} /> Add Rule
        </button>
      </div>

      {showAdd && (
        <div className="bg-surface-1 border border-border rounded-xl p-4 space-y-3">
          <InputField label="Rule Name" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="e.g. Django CSRF" />
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Extract From" value={form.extractFrom} onChange={v => setForm(f => ({ ...f, extractFrom: v as CsrfRule['extractFrom'] }))} options={['header', 'body', 'cookie', 'meta']} />
            <InputField label="Extract Pattern (regex)" value={form.extractPattern} onChange={v => setForm(f => ({ ...f, extractPattern: v }))} placeholder='name="csrf" value="(.+?)"' mono />
            <SelectField label="Inject As" value={form.injectAs} onChange={v => setForm(f => ({ ...f, injectAs: v as CsrfRule['injectAs'] }))} options={['header', 'body', 'query']} />
            <InputField label="Inject Name" value={form.injectName} onChange={v => setForm(f => ({ ...f, injectName: v }))} placeholder="X-CSRF-Token" />
          </div>
          <InputField label="Domain Pattern" value={form.domainPattern} onChange={v => setForm(f => ({ ...f, domainPattern: v }))} placeholder="*.example.com" />
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowAdd(false)} className="px-3 py-1.5 text-xs text-text-muted">Cancel</button>
            <button onClick={addRule} disabled={!form.name || !form.extractPattern} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium disabled:opacity-40">Save Rule</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {rules.map(r => (
          <div key={r.id} className={cn('p-3 bg-surface-1 border rounded-xl transition-all', r.enabled ? 'border-accent/20' : 'border-border opacity-60')}>
            <div className="flex items-center gap-3">
              <button onClick={() => toggleRule(r.id)} className={cn('w-8 h-4 rounded-full relative transition-colors', r.enabled ? 'bg-accent' : 'bg-surface-2')}>
                <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform', r.enabled ? 'left-4' : 'left-0.5')} />
              </button>
              <div className="flex-1">
                <div className="text-xs font-medium text-text-primary">{r.name}</div>
                <div className="flex items-center gap-2 text-2xs text-text-muted mt-0.5">
                  <span>Extract: <span className="text-text-secondary">{r.extractFrom}</span></span>
                  <ArrowRight size={8} />
                  <span>Inject: <span className="text-text-secondary">{r.injectAs} → {r.injectName}</span></span>
                  <span className="text-text-muted">({r.domainPattern})</span>
                </div>
              </div>
              <button onClick={() => removeRule(r.id)} className="p-1.5 text-text-muted hover:text-red-400"><Trash2 size={12} /></button>
            </div>
            <div className="mt-2 px-11 text-2xs font-mono text-text-muted truncate">{r.extractPattern}</div>
          </div>
        ))}
        {rules.length === 0 && (
          <div className="text-center py-8 text-text-muted text-xs">No CSRF rules configured</div>
        )}
      </div>

      <div className="bg-surface-1 border border-border rounded-xl p-4">
        <h4 className="text-xs font-semibold text-text-primary mb-2">Common CSRF Patterns</h4>
        <div className="grid grid-cols-2 gap-2">
          {[
            { name: 'Django', extract: 'cookie: csrftoken', inject: 'X-CSRFToken' },
            { name: 'Rails', extract: 'meta[name="csrf-token"]', inject: 'X-CSRF-Token' },
            { name: 'Laravel', extract: 'meta[name="csrf-token"]', inject: 'X-CSRF-TOKEN' },
            { name: 'Express (csurf)', extract: 'cookie: _csrf', inject: 'CSRF-Token' },
          ].map(p => (
            <button
              key={p.name}
              onClick={() => setForm(f => ({ ...f, name: p.name + ' CSRF', extractFrom: p.extract.startsWith('cookie') ? 'cookie' : 'meta', extractPattern: p.extract, injectAs: 'header', injectName: p.inject }))}
              className="flex items-center gap-2 p-2.5 bg-surface-0 border border-border rounded-lg hover:border-accent/30 transition-colors text-left"
            >
              <Settings size={12} className="text-accent flex-shrink-0" />
              <div>
                <div className="text-xs font-medium text-text-primary">{p.name}</div>
                <div className="text-2xs text-text-muted">{p.inject}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ──────────────────
export function AuthTokenHandler() {
  const [activeTab, setActiveTab] = useState<TabId>('store')

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4 py-2.5">
        <div className="flex items-center gap-1">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
                activeTab === t.id
                  ? 'bg-accent/10 text-accent'
                  : 'text-text-muted hover:text-text-secondary hover:bg-surface-0'
              )}
            >
              <t.icon size={13} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6" style={{ minHeight: 0 }}>
        <div className="max-w-5xl mx-auto">
          {activeTab === 'store' && <TokenStoreTab />}
          {activeTab === 'jwt' && <JwtAnalyzerTab />}
          {activeTab === 'oauth' && <OAuthFlowTab />}
          {activeTab === 'inject' && <InjectRulesTab />}
          {activeTab === 'cookies' && <CookieJarTab />}
          {activeTab === 'csrf' && <CsrfHandlerTab />}
        </div>
      </div>
    </div>
  )
}
