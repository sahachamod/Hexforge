import React, { useState, useEffect, useCallback } from 'react'
import {
  Shield, Save, Plus, X, Key, Upload, Download, Trash2,
  Globe, Play, Square, RefreshCw, ExternalLink, Chrome, AlertCircle
} from 'lucide-react'
import { cn } from '../../lib/utils'

interface DetectedBrowser {
  name: string
  id: string
  path: string
  icon: string
}

export function SettingsProxy() {
  const [address, setAddress] = useState('127.0.0.1')
  const [port, setPort] = useState('8080')
  const [timeout, setTimeout_] = useState('30')
  const [maxBody, setMaxBody] = useState('10')
  const [upstreamEnabled, setUpstreamEnabled] = useState(false)
  const [upstreamHost, setUpstreamHost] = useState('')
  const [upstreamPort, setUpstreamPort] = useState('')
  const [upstreamType, setUpstreamType] = useState<'http' | 'socks5'>('http')
  const [upstreamUser, setUpstreamUser] = useState('')
  const [upstreamPass, setUpstreamPass] = useState('')
  const [caStatus, setCaStatus] = useState<'none' | 'generated' | 'trusted'>('none')
  const [saved, setSaved] = useState(false)

  // Browser state
  const [browsers, setBrowsers] = useState<DetectedBrowser[]>([])
  const [selectedBrowser, setSelectedBrowser] = useState('')
  const [browserUrl, setBrowserUrl] = useState('')
  const [browserIncognito, setBrowserIncognito] = useState(true)
  const [browserIgnoreCerts, setBrowserIgnoreCerts] = useState(true)
  const [browserDisableWebSec, setBrowserDisableWebSec] = useState(false)
  const [browserRunning, setBrowserRunning] = useState(false)
  const [browserPid, setBrowserPid] = useState<number | null>(null)
  const [browserLaunching, setBrowserLaunching] = useState(false)
  const [browserError, setBrowserError] = useState('')

  const refreshBrowserStatus = useCallback(async () => {
    const res = await window.omega.browser.status()
    if (res.success) {
      const s = res.data as any
      setBrowserRunning(s.running)
      setBrowserPid(s.pid)
    }
  }, [])

  useEffect(() => {
    window.omega.settings.getAll().then((res) => {
      if (res.success && res.data) {
        setAddress(res.data.proxy.listenAddress)
        setPort(String(res.data.proxy.listenPort))
        setTimeout_(String(res.data.proxy.connectionTimeout / 1000))
        setMaxBody(String(res.data.proxy.maxBodySize / (1024 * 1024)))
        if (res.data.proxy.upstreamProxy) {
          setUpstreamEnabled(true)
          setUpstreamHost(res.data.proxy.upstreamProxy.host)
          setUpstreamPort(String(res.data.proxy.upstreamProxy.port))
          setUpstreamType(res.data.proxy.upstreamProxy.type)
        }
      }
    })
    window.omega.certs.status().then((res) => {
      if (res.success && res.data) {
        const status = res.data as { caExists?: boolean; trusted?: boolean; generated?: boolean }
        setCaStatus(status.trusted ? 'trusted' : (status.caExists || status.generated) ? 'generated' : 'none')
      }
    })
    // Detect browsers
    window.omega.browser.detect().then((res) => {
      if (res.success && res.data) {
        const list = res.data as DetectedBrowser[]
        setBrowsers(list)
        if (list.length > 0) setSelectedBrowser(list[0].id)
      }
    })
    refreshBrowserStatus()
    const interval = setInterval(refreshBrowserStatus, 3000)
    return () => clearInterval(interval)
  }, [refreshBrowserStatus])

  const handleSave = async () => {
    await window.omega.settings.set('proxy', {
      listenAddress: address,
      listenPort: parseInt(port, 10) || 8080,
      interceptEnabled: false,
      interceptRequests: true,
      interceptResponses: false,
      interceptRules: [],
      upstreamProxy: upstreamEnabled ? {
        host: upstreamHost,
        port: parseInt(upstreamPort, 10) || 8080,
        type: upstreamType,
        username: upstreamUser || undefined,
        password: upstreamPass || undefined
      } : null,
      connectionTimeout: (parseInt(timeout, 10) || 30) * 1000,
      maxBodySize: (parseInt(maxBody, 10) || 10) * 1024 * 1024
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleGenerateCA = async () => {
    const result = await window.omega.certs.generateCA()
    if (result.success) setCaStatus('generated')
  }

  const handleExportCA = async () => {
    await window.omega.certs.export('')
  }

  const handleRemoveCA = async () => {
    const result = await window.omega.certs.remove()
    if (result.success) setCaStatus('none')
  }

  const handleLaunchBrowser = async () => {
    setBrowserError('')
    setBrowserLaunching(true)
    try {
      const result = await window.omega.browser.launch({
        browserId: selectedBrowser,
        proxyAddress: address,
        proxyPort: parseInt(port, 10) || 8080,
        url: browserUrl || undefined,
        incognito: browserIncognito,
        ignoreCertErrors: browserIgnoreCerts,
        disableWebSecurity: browserDisableWebSec
      })
      if (result.success) {
        const d = result.data as any
        setBrowserRunning(true)
        setBrowserPid(d.pid)
      } else {
        setBrowserError(result.error || 'Failed to launch browser')
      }
    } catch (e: any) {
      setBrowserError(e.message)
    }
    setBrowserLaunching(false)
  }

  const handleCloseBrowser = async () => {
    await window.omega.browser.close()
    setBrowserRunning(false)
    setBrowserPid(null)
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Shield size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Proxy Settings</h1>
        <div className="flex-1" />
        <button
          onClick={handleSave}
          className={cn(
            'flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium transition-colors',
            saved ? 'bg-green-500/20 text-green-400' : 'bg-accent hover:bg-accent-hover text-white'
          )}
        >
          <Save size={12} /> {saved ? 'Saved!' : 'Save'}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-xl space-y-6">
          {/* Listener */}
          <section>
            <h2 className="text-xs font-semibold text-text-primary mb-3">Proxy Listener</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-2xs text-text-muted mb-1">Listen Address</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>
              <div>
                <label className="block text-2xs text-text-muted mb-1">Port</label>
                <input type="number" value={port} onChange={(e) => setPort(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>
            </div>
          </section>

          {/* Timeouts */}
          <section>
            <h2 className="text-xs font-semibold text-text-primary mb-3">Connection</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-2xs text-text-muted mb-1">Connection Timeout (seconds)</label>
                <input type="number" value={timeout} onChange={(e) => setTimeout_(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>
              <div>
                <label className="block text-2xs text-text-muted mb-1">Max Body Size (MB)</label>
                <input type="number" value={maxBody} onChange={(e) => setMaxBody(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary focus:outline-none focus:border-accent" />
              </div>
            </div>
          </section>

          {/* Upstream Proxy */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-text-primary">Upstream Proxy</h2>
              <button onClick={() => setUpstreamEnabled(!upstreamEnabled)}
                className={cn('w-10 h-5 rounded-full transition-colors relative', upstreamEnabled ? 'bg-accent' : 'bg-surface-3')}>
                <div className={cn('w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform', upstreamEnabled ? 'translate-x-5' : 'translate-x-0.5')} />
              </button>
            </div>
            {upstreamEnabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-2xs text-text-muted mb-1">Host</label>
                    <input type="text" value={upstreamHost} onChange={(e) => setUpstreamHost(e.target.value)} placeholder="proxy.example.com"
                      className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                  </div>
                  <div>
                    <label className="block text-2xs text-text-muted mb-1">Port</label>
                    <input type="number" value={upstreamPort} onChange={(e) => setUpstreamPort(e.target.value)} placeholder="8080"
                      className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                  </div>
                </div>
                <div>
                  <label className="block text-2xs text-text-muted mb-1">Type</label>
                  <div className="flex gap-2">
                    {(['http', 'socks5'] as const).map((t) => (
                      <button key={t} onClick={() => setUpstreamType(t)}
                        className={cn('px-3 py-1.5 text-xs rounded-md border transition-colors uppercase',
                          upstreamType === t ? 'border-accent bg-accent-muted text-accent' : 'border-border bg-surface-2 text-text-muted')}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-2xs text-text-muted mb-1">Username (optional)</label>
                    <input type="text" value={upstreamUser} onChange={(e) => setUpstreamUser(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm text-text-primary focus:outline-none focus:border-accent" />
                  </div>
                  <div>
                    <label className="block text-2xs text-text-muted mb-1">Password (optional)</label>
                    <input type="password" value={upstreamPass} onChange={(e) => setUpstreamPass(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm text-text-primary focus:outline-none focus:border-accent" />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* TLS Certificates */}
          <section>
            <h2 className="text-xs font-semibold text-text-primary mb-3">TLS Certificates</h2>
            <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Key size={14} className={caStatus === 'trusted' ? 'text-green-400' : caStatus === 'generated' ? 'text-orange-400' : 'text-text-muted'} />
                <span className="text-xs text-text-secondary">
                  CA Status: {caStatus === 'trusted' ? 'Generated & Trusted' : caStatus === 'generated' ? 'Generated (not trusted by OS)' : 'Not generated'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {caStatus === 'none' && (
                  <button onClick={handleGenerateCA} className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors">
                    <Plus size={12} /> Generate CA
                  </button>
                )}
                {caStatus !== 'none' && (
                  <>
                    <button onClick={handleExportCA} className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-2 hover:bg-surface-3 text-text-secondary rounded-md text-xs font-medium transition-colors border border-border">
                      <Download size={12} /> Export CA
                    </button>
                    <button onClick={handleGenerateCA} className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-2 hover:bg-surface-3 text-text-secondary rounded-md text-xs font-medium transition-colors border border-border">
                      Regenerate
                    </button>
                    <button onClick={handleRemoveCA} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-md text-xs font-medium transition-colors border border-red-500/30">
                      <Trash2 size={12} /> Remove
                    </button>
                  </>
                )}
              </div>
              <p className="text-2xs text-text-muted">
                Install the CA certificate in your browser or OS to intercept HTTPS traffic without warnings.
              </p>
            </div>
          </section>

          {/* Browser Configuration */}
          <section>
            <h2 className="text-xs font-semibold text-text-primary mb-3">Open Browser</h2>
            <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-4">
              {/* Status indicator */}
              {browserRunning && (
                <div className="flex items-center gap-2 px-3 py-2 bg-green-500/10 border border-green-500/30 rounded-md">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-xs text-green-400 font-medium">
                    Browser running (PID: {browserPid})
                  </span>
                  <div className="flex-1" />
                  <button
                    onClick={handleCloseBrowser}
                    className="flex items-center gap-1 px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded text-2xs font-medium transition-colors"
                  >
                    <Square size={10} /> Stop
                  </button>
                </div>
              )}

              {browserError && (
                <div className="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-md">
                  <AlertCircle size={12} className="text-red-400" />
                  <span className="text-xs text-red-400">{browserError}</span>
                  <button onClick={() => setBrowserError('')} className="ml-auto text-red-400 hover:text-red-300">
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* Browser selection */}
              <div>
                <label className="block text-2xs text-text-muted mb-1.5">Browser</label>
                {browsers.length === 0 ? (
                  <div className="text-xs text-text-muted italic py-2">No browsers detected on system</div>
                ) : (
                  <div className="flex gap-2 flex-wrap">
                    {browsers.map((b) => (
                      <button
                        key={b.id}
                        onClick={() => setSelectedBrowser(b.id)}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors border',
                          selectedBrowser === b.id
                            ? 'border-accent bg-accent/10 text-accent'
                            : 'border-border bg-surface-2 text-text-secondary hover:bg-surface-3'
                        )}
                      >
                        {b.id === 'firefox' ? (
                          <Globe size={14} />
                        ) : (
                          <Chrome size={14} />
                        )}
                        {b.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Start URL */}
              <div>
                <label className="block text-2xs text-text-muted mb-1">Start URL</label>
                <input
                  type="text"
                  value={browserUrl}
                  onChange={(e) => setBrowserUrl(e.target.value)}
                  placeholder="https://example.com (blank = about:blank)"
                  className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-sm font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              {/* Proxy info */}
              <div className="flex items-center gap-2 px-3 py-2 bg-accent/5 border border-accent/20 rounded-md">
                <Shield size={12} className="text-accent" />
                <span className="text-2xs text-text-secondary">
                  Proxy: <span className="font-mono text-text-primary">{address}:{port}</span>
                </span>
              </div>

              {/* Options */}
              <div>
                <label className="block text-2xs text-text-muted mb-2">Options</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <div
                      onClick={() => setBrowserIncognito(!browserIncognito)}
                      className={cn(
                        'w-8 h-4 rounded-full transition-colors relative cursor-pointer',
                        browserIncognito ? 'bg-accent' : 'bg-surface-3'
                      )}
                    >
                      <div className={cn(
                        'w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform',
                        browserIncognito ? 'translate-x-4' : 'translate-x-0.5'
                      )} />
                    </div>
                    <span className="text-xs text-text-secondary group-hover:text-text-primary transition-colors">
                      Private / Incognito mode
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <div
                      onClick={() => setBrowserIgnoreCerts(!browserIgnoreCerts)}
                      className={cn(
                        'w-8 h-4 rounded-full transition-colors relative cursor-pointer',
                        browserIgnoreCerts ? 'bg-accent' : 'bg-surface-3'
                      )}
                    >
                      <div className={cn(
                        'w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform',
                        browserIgnoreCerts ? 'translate-x-4' : 'translate-x-0.5'
                      )} />
                    </div>
                    <span className="text-xs text-text-secondary group-hover:text-text-primary transition-colors">
                      Ignore certificate errors
                    </span>
                    <span className="text-2xs text-text-muted">(recommended for interception)</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <div
                      onClick={() => setBrowserDisableWebSec(!browserDisableWebSec)}
                      className={cn(
                        'w-8 h-4 rounded-full transition-colors relative cursor-pointer',
                        browserDisableWebSec ? 'bg-orange-500' : 'bg-surface-3'
                      )}
                    >
                      <div className={cn(
                        'w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform',
                        browserDisableWebSec ? 'translate-x-4' : 'translate-x-0.5'
                      )} />
                    </div>
                    <span className="text-xs text-text-secondary group-hover:text-text-primary transition-colors">
                      Disable web security
                    </span>
                    <span className="text-2xs text-orange-400">(CORS, same-origin)</span>
                  </label>
                </div>
              </div>

              {/* Launch button */}
              <div className="pt-1">
                <button
                  onClick={browserRunning ? handleCloseBrowser : handleLaunchBrowser}
                  disabled={browserLaunching || browsers.length === 0}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-all w-full justify-center',
                    browserRunning
                      ? 'bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30'
                      : 'bg-accent hover:bg-accent-hover text-white',
                    (browserLaunching || browsers.length === 0) && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  {browserLaunching ? (
                    <><RefreshCw size={14} className="animate-spin" /> Launching...</>
                  ) : browserRunning ? (
                    <><Square size={14} /> Close Browser</>
                  ) : (
                    <><ExternalLink size={14} /> Open Browser</>
                  )}
                </button>
              </div>

              <p className="text-2xs text-text-muted">
                Launches a browser pre-configured to route all traffic through HexForge's proxy. Uses a separate profile to avoid affecting your normal browser data.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
