import React, { useState, useEffect } from 'react'
import { Moon, Sun, Save, BrainCircuit, CheckCircle2, AlertCircle, Loader2, Zap, Terminal, RefreshCw } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

interface CLIStatus {
  available: boolean
  path: string | null
  version: string | null
}

export function SettingsGeneral() {
  const { theme, setTheme, currentView } = useAppStore()
  const [proxyPort, setProxyPort] = useState('8080')
  const [proxyAddress, setProxyAddress] = useState('127.0.0.1')
  const [maxHistory, setMaxHistory] = useState('50000')
  const [confirmDelete, setConfirmDelete] = useState(true)
  const [saved, setSaved] = useState(false)

  // AI Settings
  const [aiEnabled, setAiEnabled] = useState(true)
  const [cliStatus, setCLIStatus] = useState<CLIStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [testResult, setTestResult] = useState<'none' | 'success' | 'error'>('none')
  const [testMsg, setTestMsg] = useState('')

  const isAiPage = currentView === 'settings-ai'

  useEffect(() => {
    window.omega.settings.getAll().then((res) => {
      if (res.success && res.data) {
        setProxyPort(String(res.data.proxy.listenPort))
        setProxyAddress(res.data.proxy.listenAddress)
        setMaxHistory(String(res.data.general.maxHistoryItems))
        setConfirmDelete(res.data.general.confirmDeletion)
        if (res.data.ai) {
          setAiEnabled(res.data.ai.enabled)
        }
      }
    })
  }, [])

  useEffect(() => {
    if (isAiPage) checkCLI()
  }, [isAiPage])

  const checkCLI = async () => {
    setChecking(true)
    try {
      const res = await window.omega.ai.status()
      if (res.success) setCLIStatus(res.data as CLIStatus)
    } catch {}
    setChecking(false)
  }

  const testConnection = async () => {
    setTestResult('none')
    setTestMsg('')
    setChecking(true)
    try {
      const res = await window.omega.ai.chat({
        messages: [{ role: 'user', content: 'Reply with exactly: HexForge AI Connected' }],
      })
      if (res.success && res.data) {
        const data = res.data as { content: string; model: string }
        setTestResult('success')
        setTestMsg(`Model: ${data.model}`)
      } else {
        setTestResult('error')
        setTestMsg(res.error || 'Connection failed')
      }
    } catch (e) {
      setTestResult('error')
      setTestMsg(String(e))
    }
    setChecking(false)
  }

  const handleSave = async () => {
    await window.omega.settings.set('proxy', {
      listenAddress: proxyAddress,
      listenPort: parseInt(proxyPort, 10) || 8080,
      interceptEnabled: false,
      interceptRequests: true,
      interceptResponses: false,
      interceptRules: [],
      upstreamProxy: null,
      connectionTimeout: 30000,
      maxBodySize: 10 * 1024 * 1024
    })
    await window.omega.settings.set('general', {
      maxHistoryItems: parseInt(maxHistory, 10) || 50000,
      autoSaveInterval: 30000,
      confirmDeletion: confirmDelete
    })
    await window.omega.settings.set('ai', {
      enabled: aiEnabled,
      apiKey: '',
      model: 'local-claude-cli',
      maxTokens: 4096,
      temperature: 0.3
    })
    await window.omega.settings.set('theme', theme)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const themes: { value: 'dark' | 'light'; label: string; icon: React.ElementType }[] = [
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'light', label: 'Light', icon: Sun }
  ]

  if (isAiPage) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl space-y-8">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit size={22} className="text-accent" />
              <h1 className="text-xl font-bold text-text-primary">AI Configuration</h1>
            </div>
            <p className="text-sm text-text-secondary mt-1">
              HexForge connects to your local Claude Code CLI — no API key needed
            </p>
          </div>

          {/* Enable/Disable */}
          <section>
            <div className="flex items-center justify-between p-4 bg-surface-1 border border-border rounded-lg">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">AI Assistant</h3>
                <p className="text-xs text-text-muted mt-0.5">Enable AI-powered pentesting features</p>
              </div>
              <button
                onClick={() => setAiEnabled(!aiEnabled)}
                className={cn(
                  'relative w-11 h-6 rounded-full transition-colors',
                  aiEnabled ? 'bg-accent' : 'bg-surface-3'
                )}
              >
                <div
                  className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform"
                  style={{ left: '2px', transform: aiEnabled ? 'translateX(20px)' : 'translateX(0)' }}
                />
              </button>
            </div>
          </section>

          {/* Claude CLI Status */}
          <section>
            <h2 className="text-sm font-semibold text-text-primary mb-3">Claude Code CLI</h2>
            <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    'w-10 h-10 rounded-lg flex items-center justify-center',
                    cliStatus?.available ? 'bg-green-500/10' : 'bg-red-500/10'
                  )}>
                    <Terminal size={20} className={cliStatus?.available ? 'text-green-400' : 'text-red-400'} />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-text-primary flex items-center gap-2">
                      {checking ? (
                        <><Loader2 size={14} className="animate-spin" /> Checking...</>
                      ) : cliStatus?.available ? (
                        <><CheckCircle2 size={14} className="text-green-400" /> Claude CLI Connected</>
                      ) : (
                        <><AlertCircle size={14} className="text-red-400" /> Claude CLI Not Found</>
                      )}
                    </div>
                    {cliStatus?.available && (
                      <div className="text-2xs text-text-muted mt-0.5 font-mono">
                        {cliStatus.version} &middot; {cliStatus.path}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={checkCLI}
                  disabled={checking}
                  className="p-2 rounded hover:bg-surface-2 text-text-muted hover:text-text-secondary transition-colors"
                  title="Refresh"
                >
                  <RefreshCw size={14} className={checking ? 'animate-spin' : ''} />
                </button>
              </div>

              {!cliStatus?.available && !checking && (
                <div className="bg-surface-2 rounded-md p-3 space-y-2">
                  <p className="text-xs text-text-secondary">To use AI features, install Claude Code CLI:</p>
                  <code className="block text-xs font-mono bg-surface-0 p-2 rounded text-accent">
                    npm install -g @anthropic-ai/claude-code
                  </code>
                  <p className="text-2xs text-text-muted">
                    Then authenticate with <code className="text-accent">claude login</code>
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Test Connection */}
          <section>
            <h2 className="text-sm font-semibold text-text-primary mb-3">Test Connection</h2>
            <div className="flex items-center gap-3">
              <button
                onClick={testConnection}
                disabled={checking || !cliStatus?.available}
                className="flex items-center gap-1.5 px-4 py-2 bg-surface-2 border border-border rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 transition-colors"
              >
                {checking ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                Send Test Message
              </button>
              {testResult === 'success' && (
                <div className="flex items-center gap-1.5 text-green-400 text-xs">
                  <CheckCircle2 size={12} /> Connected! {testMsg}
                </div>
              )}
              {testResult === 'error' && (
                <div className="flex items-center gap-1.5 text-red-400 text-xs">
                  <AlertCircle size={12} /> {testMsg}
                </div>
              )}
            </div>
          </section>

          {/* How it works */}
          <section>
            <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
              <h3 className="text-xs font-semibold text-text-primary">How it works</h3>
              <div className="space-y-2 text-xs text-text-muted">
                <div className="flex items-start gap-2">
                  <span className="text-accent font-bold">1.</span>
                  <span>HexForge uses your locally installed <code className="bg-surface-2 px-1 rounded text-accent">claude</code> CLI</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-accent font-bold">2.</span>
                  <span>No API key needed — uses your existing Claude Code authentication</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-accent font-bold">3.</span>
                  <span>All your Claude Code skills and MCP tools are available to the AI</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-accent font-bold">4.</span>
                  <span>Includes kali-tools, vulnerability scanning, and pentest capabilities</span>
                </div>
              </div>

              <div className="border-t border-border pt-3">
                <h4 className="text-xs font-semibold text-text-primary mb-2">AI Assistant can:</h4>
                <ul className="text-xs text-text-muted space-y-1 list-disc list-inside">
                  <li>Analyze captured HTTP traffic for vulnerabilities</li>
                  <li>Automatically scan targets for OWASP Top 10 issues</li>
                  <li>Generate context-aware attack payloads (XSS, SQLi, SSRF, etc.)</li>
                  <li>Explain responses, headers, and security mechanisms</li>
                  <li>Guide you through penetration testing methodology</li>
                  <li>Use kali-tools MCP for nmap, sqlmap, gobuster, etc.</li>
                </ul>
              </div>
            </div>
          </section>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-md text-sm font-medium transition-colors"
            >
              <Save size={14} />
              {saved ? 'Saved!' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-2xl space-y-8">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Settings</h1>
          <p className="text-sm text-text-secondary mt-1">Configure HexForge preferences</p>
        </div>

        {/* Theme */}
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Appearance</h2>
          <div className="flex gap-3">
            {themes.map((t) => (
              <button
                key={t.value}
                onClick={() => setTheme(t.value)}
                className={cn(
                  'flex items-center gap-2 px-4 py-3 rounded-lg border transition-colors',
                  theme === t.value
                    ? 'border-accent bg-accent-muted text-accent'
                    : 'border-border bg-surface-1 text-text-muted hover:text-text-secondary hover:border-border'
                )}
              >
                <t.icon size={16} />
                <span className="text-sm font-medium">{t.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Proxy */}
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Default Proxy</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Listen Address</label>
              <input
                type="text"
                value={proxyAddress}
                onChange={(e) => setProxyAddress(e.target.value)}
                className="w-full px-3 py-2 bg-surface-1 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Listen Port</label>
              <input
                type="number"
                value={proxyPort}
                onChange={(e) => setProxyPort(e.target.value)}
                className="w-full px-3 py-2 bg-surface-1 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        </section>

        {/* General */}
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">General</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-text-muted mb-1">Max History Items</label>
              <input
                type="number"
                value={maxHistory}
                onChange={(e) => setMaxHistory(e.target.value)}
                className="w-full max-w-xs px-3 py-2 bg-surface-1 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmDelete}
                onChange={(e) => setConfirmDelete(e.target.checked)}
                className="rounded border-border"
              />
              <span className="text-sm text-text-secondary">Confirm before deleting items</span>
            </label>
          </div>
        </section>

        {/* AI Quick Link */}
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">AI Assistant</h2>
          <div className="flex items-center justify-between p-4 bg-surface-1 border border-border rounded-lg">
            <div className="flex items-center gap-3">
              <BrainCircuit size={18} className={aiEnabled ? 'text-accent' : 'text-text-muted'} />
              <div>
                <div className="text-sm text-text-primary font-medium">
                  {aiEnabled ? 'AI Assistant Enabled' : 'AI Assistant Disabled'}
                </div>
                <div className="text-2xs text-text-muted">
                  Uses local Claude Code CLI — no API key needed
                </div>
              </div>
            </div>
            <button
              onClick={() => useAppStore.getState().setCurrentView('settings-ai')}
              className="px-3 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors"
            >
              Configure
            </button>
          </div>
        </section>

        {/* About */}
        <section>
          <h2 className="text-sm font-semibold text-text-primary mb-3">About</h2>
          <div className="bg-surface-1 border border-border rounded-lg p-4 text-sm text-text-secondary space-y-1">
            <div>HexForge v0.1.0</div>
            <div>Desktop Web Application Penetration Testing Suite</div>
            <div className="text-text-muted text-xs">Electron + React + TypeScript + SQLite</div>
          </div>
        </section>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-md text-sm font-medium transition-colors"
          >
            <Save size={14} />
            {saved ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  )
}
