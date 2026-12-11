import React, { useState } from 'react'
import {
  Play, Plus, Trash2, ChevronDown, ChevronRight, GripVertical,
  Settings2, Shield, Cookie, KeyRound, RefreshCw, Eye, EyeOff,
  ArrowDown, ArrowUp, Check, X, Copy, Zap, FileCode,
  Globe, Lock, Workflow, ToggleLeft, ToggleRight, FlaskConical,
  ListOrdered, Variable, Regex, Braces, Send, Loader2,
  AlertTriangle, CheckCircle2, Clock, Hash
} from 'lucide-react'
import { cn } from '../../lib/utils'

type Tab = 'rules' | 'macros' | 'tokens' | 'test'
type ActionType = 'run-macro' | 'update-cookies' | 'add-header' | 'check-session'
type TriggerType = 'before-request' | 'on-403' | 'on-token-expiry' | 'on-redirect'
type ExtractionType = 'regex' | 'jsonpath' | 'header' | 'cookie'
type InjectionTarget = 'header' | 'cookie' | 'body-param' | 'url-param' | 'bearer'

interface SessionRule {
  id: string
  name: string
  scope: string
  trigger: TriggerType
  actionType: ActionType
  macroId?: string
  headerName?: string
  headerValue?: string
  enabled: boolean
  priority: number
}

interface ExtractionRule {
  type: ExtractionType
  pattern: string
  variable: string
}

interface InjectionRule {
  target: InjectionTarget
  paramName: string
  variable: string
}

interface MacroStep {
  id: string
  method: string
  url: string
  headers: string
  body: string
  extractions: ExtractionRule[]
  injections: InjectionRule[]
}

interface Macro {
  id: string
  name: string
  description: string
  steps: MacroStep[]
}

interface TokenPattern {
  id: string
  name: string
  type: 'jwt' | 'csrf' | 'session' | 'custom'
  pattern: string
  autoRefresh: boolean
  refreshInterval: number
}

interface CookieEntry {
  domain: string
  name: string
  value: string
  path: string
  secure: boolean
  httpOnly: boolean
  expires: string
}

interface TestResult {
  stepIndex: number
  status: number
  extracted: Record<string, string>
  responsePreview: string
}

const TRIGGER_LABELS: Record<TriggerType, string> = {
  'before-request': 'Before Each Request',
  'on-403': 'On 403 Forbidden',
  'on-token-expiry': 'On Token Expiry',
  'on-redirect': 'On Redirect to Login',
}

const ACTION_LABELS: Record<ActionType, string> = {
  'run-macro': 'Run Macro',
  'update-cookies': 'Update Cookies',
  'add-header': 'Add/Replace Header',
  'check-session': 'Check Session Validity',
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']

function uid() { return Math.random().toString(36).slice(2, 10) }

export function MacroEditor() {
  const [tab, setTab] = useState<Tab>('rules')

  // Rules state
  const [rules, setRules] = useState<SessionRule[]>([
    { id: uid(), name: 'Auto-refresh JWT', scope: '*', trigger: 'on-403', actionType: 'run-macro', macroId: '', enabled: true, priority: 1 },
    { id: uid(), name: 'Add CSRF Token', scope: 'https://target.com/*', trigger: 'before-request', actionType: 'add-header', headerName: 'X-CSRF-Token', headerValue: '{{csrf_token}}', enabled: true, priority: 2 },
  ])
  const [showRuleForm, setShowRuleForm] = useState(false)
  const [ruleForm, setRuleForm] = useState<Partial<SessionRule>>({ trigger: 'before-request', actionType: 'run-macro', scope: '*', enabled: true })

  // Macros state
  const [macros, setMacros] = useState<Macro[]>([
    {
      id: 'demo-login',
      name: 'Login Flow',
      description: 'Authenticates and extracts session token',
      steps: [
        {
          id: uid(),
          method: 'POST',
          url: 'https://target.com/api/login',
          headers: 'Content-Type: application/json',
          body: '{"username":"admin","password":"test123"}',
          extractions: [{ type: 'jsonpath', pattern: '$.token', variable: 'auth_token' }],
          injections: [],
        },
        {
          id: uid(),
          method: 'GET',
          url: 'https://target.com/api/profile',
          headers: 'Authorization: Bearer {{auth_token}}',
          body: '',
          extractions: [{ type: 'jsonpath', pattern: '$.csrf', variable: 'csrf_token' }],
          injections: [{ target: 'bearer', paramName: 'Authorization', variable: 'auth_token' }],
        }
      ]
    }
  ])
  const [showMacroForm, setShowMacroForm] = useState(false)
  const [macroForm, setMacroForm] = useState<Partial<Macro>>({ name: '', description: '', steps: [] })
  const [expandedMacro, setExpandedMacro] = useState<string | null>(null)
  const [editingStep, setEditingStep] = useState<MacroStep | null>(null)

  // Token state
  const [tokenPatterns, setTokenPatterns] = useState<TokenPattern[]>([
    { id: uid(), name: 'JWT Bearer', type: 'jwt', pattern: 'eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+', autoRefresh: true, refreshInterval: 300 },
    { id: uid(), name: 'CSRF Token', type: 'csrf', pattern: '<meta name="csrf-token" content="([^"]+)"', autoRefresh: false, refreshInterval: 0 },
    { id: uid(), name: 'Session ID', type: 'session', pattern: 'PHPSESSID|JSESSIONID|connect\\.sid', autoRefresh: false, refreshInterval: 0 },
  ])
  const [showTokenForm, setShowTokenForm] = useState(false)
  const [tokenForm, setTokenForm] = useState<Partial<TokenPattern>>({ type: 'custom', autoRefresh: false, refreshInterval: 0 })
  const [cookieJar] = useState<CookieEntry[]>([
    { domain: 'target.com', name: 'PHPSESSID', value: 'abc123def456', path: '/', secure: true, httpOnly: true, expires: '2026-12-31' },
    { domain: 'target.com', name: '_csrf', value: 'x9f8k2m1', path: '/', secure: true, httpOnly: false, expires: 'Session' },
    { domain: 'api.target.com', name: 'jwt', value: 'eyJhbGciOi...', path: '/', secure: true, httpOnly: true, expires: '2026-12-12' },
  ])

  // Test state
  const [testMacroId, setTestMacroId] = useState('')
  const [testRunning, setTestRunning] = useState(false)
  const [testResults, setTestResults] = useState<TestResult[]>([])

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'rules', label: 'Session Rules', icon: Shield },
    { key: 'macros', label: 'Macros', icon: Workflow },
    { key: 'tokens', label: 'Tokens & Cookies', icon: KeyRound },
    { key: 'test', label: 'Test Runner', icon: FlaskConical },
  ]

  // Rule handlers
  const addRule = () => {
    if (!ruleForm.name) return
    setRules(prev => [...prev, { ...ruleForm, id: uid(), priority: prev.length + 1, enabled: true } as SessionRule])
    setRuleForm({ trigger: 'before-request', actionType: 'run-macro', scope: '*', enabled: true })
    setShowRuleForm(false)
  }
  const toggleRule = (id: string) => setRules(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r))
  const deleteRule = (id: string) => setRules(prev => prev.filter(r => r.id !== id))
  const moveRule = (id: string, dir: -1 | 1) => {
    setRules(prev => {
      const idx = prev.findIndex(r => r.id === id)
      if ((dir === -1 && idx === 0) || (dir === 1 && idx === prev.length - 1)) return prev
      const copy = [...prev]
      ;[copy[idx], copy[idx + dir]] = [copy[idx + dir], copy[idx]]
      return copy.map((r, i) => ({ ...r, priority: i + 1 }))
    })
  }

  // Macro handlers
  const addMacro = () => {
    if (!macroForm.name) return
    setMacros(prev => [...prev, { id: uid(), name: macroForm.name!, description: macroForm.description || '', steps: macroForm.steps || [] }])
    setMacroForm({ name: '', description: '', steps: [] })
    setShowMacroForm(false)
  }
  const deleteMacro = (id: string) => setMacros(prev => prev.filter(m => m.id !== id))
  const addStepToMacro = (macroId: string) => {
    setMacros(prev => prev.map(m => m.id === macroId ? {
      ...m,
      steps: [...m.steps, { id: uid(), method: 'GET', url: '', headers: '', body: '', extractions: [], injections: [] }]
    } : m))
  }
  const updateStep = (macroId: string, stepId: string, updates: Partial<MacroStep>) => {
    setMacros(prev => prev.map(m => m.id === macroId ? {
      ...m, steps: m.steps.map(s => s.id === stepId ? { ...s, ...updates } : s)
    } : m))
  }
  const deleteStep = (macroId: string, stepId: string) => {
    setMacros(prev => prev.map(m => m.id === macroId ? { ...m, steps: m.steps.filter(s => s.id !== stepId) } : m))
  }
  const addExtraction = (macroId: string, stepId: string) => {
    setMacros(prev => prev.map(m => m.id === macroId ? {
      ...m, steps: m.steps.map(s => s.id === stepId ? {
        ...s, extractions: [...s.extractions, { type: 'regex' as ExtractionType, pattern: '', variable: '' }]
      } : s)
    } : m))
  }
  const addInjection = (macroId: string, stepId: string) => {
    setMacros(prev => prev.map(m => m.id === macroId ? {
      ...m, steps: m.steps.map(s => s.id === stepId ? {
        ...s, injections: [...s.injections, { target: 'header' as InjectionTarget, paramName: '', variable: '' }]
      } : s)
    } : m))
  }

  // Token handlers
  const addToken = () => {
    if (!tokenForm.name || !tokenForm.pattern) return
    setTokenPatterns(prev => [...prev, { ...tokenForm, id: uid() } as TokenPattern])
    setTokenForm({ type: 'custom', autoRefresh: false, refreshInterval: 0 })
    setShowTokenForm(false)
  }
  const deleteToken = (id: string) => setTokenPatterns(prev => prev.filter(t => t.id !== id))

  // Test handler
  const runTest = () => {
    if (!testMacroId) return
    setTestRunning(true)
    setTestResults([])
    const macro = macros.find(m => m.id === testMacroId)
    if (!macro) { setTestRunning(false); return }
    const fakeResults: TestResult[] = macro.steps.map((step, i) => ({
      stepIndex: i,
      status: 200,
      extracted: Object.fromEntries(step.extractions.map(e => [e.variable, `<extracted_${e.variable}_value>`])),
      responsePreview: `HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"status":"ok","step":${i + 1}}`,
    }))
    setTimeout(() => { setTestResults(fakeResults); setTestRunning(false) }, 1500)
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Tab Bar */}
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4">
        <div className="flex gap-1 py-2">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all',
                tab === t.key ? 'bg-accent/10 text-accent' : 'text-text-muted hover:text-text-secondary hover:bg-surface-2'
              )}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4" style={{ minHeight: 0 }}>
        {/* ============ RULES TAB ============ */}
        {tab === 'rules' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-text-primary">Session Handling Rules</h2>
                <p className="text-xs text-text-muted mt-0.5">Define rules to automatically maintain authenticated sessions during testing</p>
              </div>
              <button onClick={() => setShowRuleForm(!showRuleForm)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
                <Plus size={14} /> Add Rule
              </button>
            </div>

            {/* Add Rule Form */}
            {showRuleForm && (
              <div className="bg-surface-1 border border-accent/20 rounded-xl p-4 space-y-3">
                <div className="text-sm font-semibold text-text-primary flex items-center gap-2"><Settings2 size={14} className="text-accent" /> New Session Rule</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Rule Name</label>
                    <input value={ruleForm.name || ''} onChange={e => setRuleForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent" placeholder="e.g. Auto-refresh JWT" />
                  </div>
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Scope (URL Pattern)</label>
                    <input value={ruleForm.scope || ''} onChange={e => setRuleForm(p => ({ ...p, scope: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent" placeholder="* or https://target.com/*" />
                  </div>
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Trigger</label>
                    <select value={ruleForm.trigger} onChange={e => setRuleForm(p => ({ ...p, trigger: e.target.value as TriggerType }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent">
                      {Object.entries(TRIGGER_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Action</label>
                    <select value={ruleForm.actionType} onChange={e => setRuleForm(p => ({ ...p, actionType: e.target.value as ActionType }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent">
                      {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  {ruleForm.actionType === 'run-macro' && (
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Select Macro</label>
                      <select value={ruleForm.macroId || ''} onChange={e => setRuleForm(p => ({ ...p, macroId: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent">
                        <option value="">Choose macro...</option>
                        {macros.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                  )}
                  {ruleForm.actionType === 'add-header' && (
                    <>
                      <div>
                        <label className="text-2xs text-text-muted block mb-1">Header Name</label>
                        <input value={ruleForm.headerName || ''} onChange={e => setRuleForm(p => ({ ...p, headerName: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent" placeholder="X-CSRF-Token" />
                      </div>
                      <div>
                        <label className="text-2xs text-text-muted block mb-1">Header Value</label>
                        <input value={ruleForm.headerValue || ''} onChange={e => setRuleForm(p => ({ ...p, headerValue: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent" placeholder="{{csrf_token}}" />
                      </div>
                    </>
                  )}
                </div>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setShowRuleForm(false)} className="px-3 py-1.5 text-xs text-text-muted hover:text-text-secondary transition-colors">Cancel</button>
                  <button onClick={addRule} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium hover:bg-accent-hover transition-colors">Add Rule</button>
                </div>
              </div>
            )}

            {/* Rules List */}
            <div className="space-y-2">
              {rules.map((rule, i) => (
                <div key={rule.id} className={cn('flex items-center gap-3 bg-surface-1 border rounded-lg px-4 py-3 transition-all', rule.enabled ? 'border-border' : 'border-border opacity-50')}>
                  <GripVertical size={14} className="text-text-muted cursor-grab flex-shrink-0" />
                  <div className="w-6 h-6 rounded-full bg-surface-2 flex items-center justify-center text-2xs font-bold text-text-muted flex-shrink-0">{rule.priority}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-text-primary">{rule.name}</span>
                      <span className="px-2 py-0.5 bg-accent/10 text-accent rounded-full text-2xs">{ACTION_LABELS[rule.actionType]}</span>
                      <span className="px-2 py-0.5 bg-surface-2 text-text-muted rounded-full text-2xs">{TRIGGER_LABELS[rule.trigger]}</span>
                    </div>
                    <div className="text-2xs text-text-muted font-mono mt-0.5">{rule.scope}</div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button onClick={() => moveRule(rule.id, -1)} className="p-1 text-text-muted hover:text-text-secondary"><ArrowUp size={12} /></button>
                    <button onClick={() => moveRule(rule.id, 1)} className="p-1 text-text-muted hover:text-text-secondary"><ArrowDown size={12} /></button>
                    <button onClick={() => toggleRule(rule.id)} className={cn('p-1', rule.enabled ? 'text-green-400' : 'text-text-muted')}>
                      {rule.enabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                    </button>
                    <button onClick={() => deleteRule(rule.id)} className="p-1 text-text-muted hover:text-red-400"><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
              {rules.length === 0 && (
                <div className="text-center py-8 text-text-muted text-sm">No session rules defined. Click "Add Rule" to create one.</div>
              )}
            </div>
          </div>
        )}

        {/* ============ MACROS TAB ============ */}
        {tab === 'macros' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-text-primary">Request Macros</h2>
                <p className="text-xs text-text-muted mt-0.5">Define sequences of requests to maintain session state, with token extraction and injection</p>
              </div>
              <button onClick={() => setShowMacroForm(!showMacroForm)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
                <Plus size={14} /> New Macro
              </button>
            </div>

            {/* Add Macro Form */}
            {showMacroForm && (
              <div className="bg-surface-1 border border-accent/20 rounded-xl p-4 space-y-3">
                <div className="text-sm font-semibold text-text-primary flex items-center gap-2"><Workflow size={14} className="text-accent" /> New Macro</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Name</label>
                    <input value={macroForm.name || ''} onChange={e => setMacroForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent" placeholder="Login Flow" />
                  </div>
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Description</label>
                    <input value={macroForm.description || ''} onChange={e => setMacroForm(p => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent" placeholder="Authenticates and extracts token" />
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setShowMacroForm(false)} className="px-3 py-1.5 text-xs text-text-muted hover:text-text-secondary transition-colors">Cancel</button>
                  <button onClick={addMacro} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium hover:bg-accent-hover transition-colors">Create Macro</button>
                </div>
              </div>
            )}

            {/* Macros List */}
            {macros.map(macro => {
              const isExpanded = expandedMacro === macro.id
              return (
                <div key={macro.id} className="bg-surface-1 border border-border rounded-xl overflow-hidden">
                  <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-surface-2/50 transition-colors" onClick={() => setExpandedMacro(isExpanded ? null : macro.id)}>
                    {isExpanded ? <ChevronDown size={14} className="text-accent" /> : <ChevronRight size={14} className="text-text-muted" />}
                    <Workflow size={16} className="text-accent" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-text-primary">{macro.name}</div>
                      <div className="text-2xs text-text-muted">{macro.description} &middot; {macro.steps.length} step{macro.steps.length !== 1 ? 's' : ''}</div>
                    </div>
                    <button onClick={e => { e.stopPropagation(); deleteMacro(macro.id) }} className="p-1.5 text-text-muted hover:text-red-400"><Trash2 size={13} /></button>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-border px-4 py-3 space-y-3 bg-surface-0/50">
                      {/* Steps */}
                      {macro.steps.map((step, si) => (
                        <div key={step.id} className="bg-surface-1 border border-border rounded-lg p-3 space-y-2">
                          <div className="flex items-center gap-2 mb-2">
                            <div className="w-5 h-5 rounded-full bg-accent/10 text-accent flex items-center justify-center text-2xs font-bold">{si + 1}</div>
                            <span className="text-xs font-semibold text-text-primary">Step {si + 1}</span>
                            <button onClick={() => deleteStep(macro.id, step.id)} className="ml-auto p-1 text-text-muted hover:text-red-400"><Trash2 size={11} /></button>
                          </div>
                          <div className="grid grid-cols-[100px_1fr] gap-2">
                            <select value={step.method} onChange={e => updateStep(macro.id, step.id, { method: e.target.value })} className="px-2 py-1.5 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono focus:outline-none focus:border-accent">
                              {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                            <input value={step.url} onChange={e => updateStep(macro.id, step.id, { url: e.target.value })} className="px-2 py-1.5 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono focus:outline-none focus:border-accent" placeholder="https://target.com/api/endpoint" />
                          </div>
                          <div>
                            <label className="text-2xs text-text-muted">Headers (one per line)</label>
                            <textarea value={step.headers} onChange={e => updateStep(macro.id, step.id, { headers: e.target.value })} rows={2} className="w-full mt-0.5 px-2 py-1.5 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono focus:outline-none focus:border-accent resize-none" placeholder="Content-Type: application/json" />
                          </div>
                          <div>
                            <label className="text-2xs text-text-muted">Body</label>
                            <textarea value={step.body} onChange={e => updateStep(macro.id, step.id, { body: e.target.value })} rows={2} className="w-full mt-0.5 px-2 py-1.5 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono focus:outline-none focus:border-accent resize-none" placeholder='{"username":"admin","password":"pass"}' />
                          </div>

                          {/* Extractions */}
                          <div className="border-t border-border pt-2 mt-2">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-2xs font-semibold text-text-secondary flex items-center gap-1"><Regex size={10} /> Extract from Response</span>
                              <button onClick={() => addExtraction(macro.id, step.id)} className="text-2xs text-accent hover:text-accent-hover flex items-center gap-0.5"><Plus size={10} /> Add</button>
                            </div>
                            {step.extractions.map((ext, ei) => (
                              <div key={ei} className="grid grid-cols-[100px_1fr_120px] gap-1.5 mb-1.5">
                                <select value={ext.type} onChange={e => {
                                  const copy = [...step.extractions]; copy[ei] = { ...ext, type: e.target.value as ExtractionType }
                                  updateStep(macro.id, step.id, { extractions: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary focus:outline-none">
                                  <option value="regex">Regex</option>
                                  <option value="jsonpath">JSONPath</option>
                                  <option value="header">Header</option>
                                  <option value="cookie">Cookie</option>
                                </select>
                                <input value={ext.pattern} onChange={e => {
                                  const copy = [...step.extractions]; copy[ei] = { ...ext, pattern: e.target.value }
                                  updateStep(macro.id, step.id, { extractions: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary font-mono focus:outline-none" placeholder={ext.type === 'jsonpath' ? '$.data.token' : 'token=([^&]+)'} />
                                <input value={ext.variable} onChange={e => {
                                  const copy = [...step.extractions]; copy[ei] = { ...ext, variable: e.target.value }
                                  updateStep(macro.id, step.id, { extractions: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary font-mono focus:outline-none" placeholder="var_name" />
                              </div>
                            ))}
                          </div>

                          {/* Injections */}
                          <div className="border-t border-border pt-2 mt-1">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-2xs font-semibold text-text-secondary flex items-center gap-1"><Variable size={10} /> Inject into Request</span>
                              <button onClick={() => addInjection(macro.id, step.id)} className="text-2xs text-accent hover:text-accent-hover flex items-center gap-0.5"><Plus size={10} /> Add</button>
                            </div>
                            {step.injections.map((inj, ii) => (
                              <div key={ii} className="grid grid-cols-[100px_1fr_120px] gap-1.5 mb-1.5">
                                <select value={inj.target} onChange={e => {
                                  const copy = [...step.injections]; copy[ii] = { ...inj, target: e.target.value as InjectionTarget }
                                  updateStep(macro.id, step.id, { injections: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary focus:outline-none">
                                  <option value="header">Header</option>
                                  <option value="cookie">Cookie</option>
                                  <option value="body-param">Body Param</option>
                                  <option value="url-param">URL Param</option>
                                  <option value="bearer">Bearer Token</option>
                                </select>
                                <input value={inj.paramName} onChange={e => {
                                  const copy = [...step.injections]; copy[ii] = { ...inj, paramName: e.target.value }
                                  updateStep(macro.id, step.id, { injections: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary font-mono focus:outline-none" placeholder="Parameter name" />
                                <input value={inj.variable} onChange={e => {
                                  const copy = [...step.injections]; copy[ii] = { ...inj, variable: e.target.value }
                                  updateStep(macro.id, step.id, { injections: copy })
                                }} className="px-1.5 py-1 bg-surface-0 border border-border rounded text-2xs text-text-primary font-mono focus:outline-none" placeholder="{{var}}" />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}

                      <button onClick={() => addStepToMacro(macro.id)} className="w-full flex items-center justify-center gap-2 py-2.5 border-2 border-dashed border-border rounded-lg text-xs text-text-muted hover:border-accent hover:text-accent transition-colors">
                        <Plus size={14} /> Add Request Step
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            {macros.length === 0 && (
              <div className="text-center py-8 text-text-muted text-sm">No macros defined. Click "New Macro" to create one.</div>
            )}
          </div>
        )}

        {/* ============ TOKENS TAB ============ */}
        {tab === 'tokens' && (
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Token Patterns */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-base font-bold text-text-primary">Token Detection Patterns</h2>
                  <p className="text-xs text-text-muted mt-0.5">Automatically detect and track authentication tokens in traffic</p>
                </div>
                <button onClick={() => setShowTokenForm(!showTokenForm)} className="flex items-center gap-1.5 px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
                  <Plus size={14} /> Add Pattern
                </button>
              </div>

              {showTokenForm && (
                <div className="bg-surface-1 border border-accent/20 rounded-xl p-4 space-y-3 mb-3">
                  <div className="grid grid-cols-4 gap-3">
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Name</label>
                      <input value={tokenForm.name || ''} onChange={e => setTokenForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent" placeholder="API Key" />
                    </div>
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Type</label>
                      <select value={tokenForm.type} onChange={e => setTokenForm(p => ({ ...p, type: e.target.value as any }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary focus:outline-none focus:border-accent">
                        <option value="jwt">JWT</option><option value="csrf">CSRF</option><option value="session">Session ID</option><option value="custom">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Pattern (Regex)</label>
                      <input value={tokenForm.pattern || ''} onChange={e => setTokenForm(p => ({ ...p, pattern: e.target.value }))} className="w-full px-3 py-2 bg-surface-0 border border-border rounded-lg text-xs text-text-primary font-mono focus:outline-none focus:border-accent" placeholder="api[_-]?key[=:]\s*([^\s&]+)" />
                    </div>
                    <div className="flex items-end gap-2">
                      <label className="flex items-center gap-1.5 text-2xs text-text-muted cursor-pointer">
                        <input type="checkbox" checked={tokenForm.autoRefresh} onChange={e => setTokenForm(p => ({ ...p, autoRefresh: e.target.checked }))} className="rounded" />
                        Auto-Refresh
                      </label>
                      {tokenForm.autoRefresh && (
                        <input type="number" value={tokenForm.refreshInterval || 300} onChange={e => setTokenForm(p => ({ ...p, refreshInterval: +e.target.value }))} className="w-20 px-2 py-1.5 bg-surface-0 border border-border rounded text-xs text-text-primary font-mono focus:outline-none" placeholder="sec" />
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => setShowTokenForm(false)} className="px-3 py-1.5 text-xs text-text-muted">Cancel</button>
                    <button onClick={addToken} className="px-4 py-1.5 bg-accent text-white rounded-lg text-xs font-medium">Add</button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {tokenPatterns.map(tp => (
                  <div key={tp.id} className="flex items-center gap-3 bg-surface-1 border border-border rounded-lg px-4 py-3">
                    <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center',
                      tp.type === 'jwt' ? 'bg-purple-500/10 text-purple-400' :
                      tp.type === 'csrf' ? 'bg-yellow-500/10 text-yellow-400' :
                      tp.type === 'session' ? 'bg-blue-500/10 text-blue-400' :
                      'bg-green-500/10 text-green-400'
                    )}>
                      {tp.type === 'jwt' ? <Lock size={14} /> : tp.type === 'csrf' ? <Shield size={14} /> : <KeyRound size={14} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-text-primary">{tp.name}</span>
                        <span className="px-1.5 py-0.5 bg-surface-2 rounded text-2xs text-text-muted uppercase">{tp.type}</span>
                        {tp.autoRefresh && (
                          <span className="px-1.5 py-0.5 bg-green-500/10 text-green-400 rounded text-2xs flex items-center gap-0.5"><RefreshCw size={8} /> {tp.refreshInterval}s</span>
                        )}
                      </div>
                      <div className="text-2xs text-text-muted font-mono mt-0.5 truncate">{tp.pattern}</div>
                    </div>
                    <button onClick={() => deleteToken(tp.id)} className="p-1.5 text-text-muted hover:text-red-400"><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            </div>

            {/* Cookie Jar */}
            <div>
              <h2 className="text-base font-bold text-text-primary mb-1">Cookie Jar</h2>
              <p className="text-xs text-text-muted mb-3">Current cookies collected from traffic and macros</p>
              <div className="bg-surface-1 border border-border rounded-xl overflow-hidden">
                <div className="grid grid-cols-[1fr_120px_1fr_60px_60px_60px_90px] gap-2 px-4 py-2 bg-surface-2 text-2xs font-semibold text-text-muted">
                  <span>Domain</span><span>Name</span><span>Value</span><span>Path</span><span>Secure</span><span>HttpOnly</span><span>Expires</span>
                </div>
                {cookieJar.map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_120px_1fr_60px_60px_60px_90px] gap-2 px-4 py-2 border-t border-border text-xs items-center">
                    <span className="text-text-primary font-mono truncate">{c.domain}</span>
                    <span className="text-accent font-mono truncate">{c.name}</span>
                    <span className="text-text-secondary font-mono truncate">{c.value}</span>
                    <span className="text-text-muted">{c.path}</span>
                    <span>{c.secure ? <Lock size={11} className="text-green-400" /> : <span className="text-text-muted">-</span>}</span>
                    <span>{c.httpOnly ? <Check size={11} className="text-green-400" /> : <span className="text-text-muted">-</span>}</span>
                    <span className="text-text-muted text-2xs">{c.expires}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============ TEST TAB ============ */}
        {tab === 'test' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <h2 className="text-base font-bold text-text-primary">Macro Test Runner</h2>
            <p className="text-xs text-text-muted">Execute a macro against a live target and inspect extracted values at each step</p>

            <div className="flex items-center gap-3">
              <select value={testMacroId} onChange={e => setTestMacroId(e.target.value)} className="flex-1 max-w-sm px-3 py-2.5 bg-surface-1 border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-accent">
                <option value="">Select a macro to test...</option>
                {macros.map(m => <option key={m.id} value={m.id}>{m.name} ({m.steps.length} steps)</option>)}
              </select>
              <button onClick={runTest} disabled={!testMacroId || testRunning} className={cn('flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors', testMacroId && !testRunning ? 'bg-accent hover:bg-accent-hover text-white' : 'bg-surface-2 text-text-muted cursor-not-allowed')}>
                {testRunning ? <><Loader2 size={16} className="animate-spin" /> Running...</> : <><Play size={16} /> Run Test</>}
              </button>
            </div>

            {/* Test Results */}
            {testResults.length > 0 && (
              <div className="space-y-3">
                {testResults.map((res, i) => {
                  const macro = macros.find(m => m.id === testMacroId)
                  const step = macro?.steps[i]
                  return (
                    <div key={i} className="bg-surface-1 border border-border rounded-xl p-4">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-7 h-7 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-bold">{i + 1}</div>
                        <span className="text-xs font-mono text-text-muted">{step?.method}</span>
                        <span className="text-xs font-mono text-text-primary flex-1 truncate">{step?.url}</span>
                        <span className={cn('px-2 py-0.5 rounded-full text-2xs font-bold', res.status < 300 ? 'bg-green-500/10 text-green-400' : res.status < 400 ? 'bg-yellow-500/10 text-yellow-400' : 'bg-red-500/10 text-red-400')}>{res.status}</span>
                      </div>

                      {Object.keys(res.extracted).length > 0 && (
                        <div className="mb-3">
                          <span className="text-2xs font-semibold text-text-secondary flex items-center gap-1 mb-1"><Variable size={10} /> Extracted Variables</span>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(res.extracted).map(([k, v]) => (
                              <div key={k} className="bg-green-500/5 border border-green-500/20 rounded px-2 py-1">
                                <span className="text-2xs text-green-400 font-mono">{`{{${k}}}`}</span>
                                <span className="text-2xs text-text-muted ml-1.5">=</span>
                                <span className="text-2xs text-text-secondary font-mono ml-1.5">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <span className="text-2xs font-semibold text-text-secondary mb-1 block">Response Preview</span>
                        <pre className="text-2xs text-text-muted font-mono bg-surface-0 border border-border rounded p-2 overflow-x-auto">{res.responsePreview}</pre>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
