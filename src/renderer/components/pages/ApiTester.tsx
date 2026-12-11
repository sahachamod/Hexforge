import React, { useState } from 'react'
import { Send, Plus, X, Save, Upload, Key, Clock } from 'lucide-react'
import { cn } from '../../lib/utils'

interface HeaderPair { key: string; value: string; enabled: boolean }
type AuthType = 'none' | 'bearer' | 'apikey' | 'basic'
type BodyType = 'none' | 'json' | 'form' | 'raw'
type ResponseTab = 'body' | 'headers' | 'cookies'

export function ApiTester() {
  const [method, setMethod] = useState('GET')
  const [url, setUrl] = useState('')
  const [headers, setHeaders] = useState<HeaderPair[]>([
    { key: 'Content-Type', value: 'application/json', enabled: true },
    { key: 'Accept', value: 'application/json', enabled: true }
  ])
  const [bodyType, setBodyType] = useState<BodyType>('json')
  const [body, setBody] = useState('')
  const [authType, setAuthType] = useState<AuthType>('none')
  const [authToken, setAuthToken] = useState('')
  const [authKey, setAuthKey] = useState('')
  const [authKeyValue, setAuthKeyValue] = useState('')
  const [basicUser, setBasicUser] = useState('')
  const [basicPass, setBasicPass] = useState('')
  const [sending, setSending] = useState(false)
  const [responseTab, setResponseTab] = useState<ResponseTab>('body')
  const [response, setResponse] = useState<{
    status: number; statusText: string; headers: Record<string, string>; body: string; duration: number; size: number
  } | null>(null)

  const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

  const addHeader = () => setHeaders([...headers, { key: '', value: '', enabled: true }])
  const removeHeader = (i: number) => setHeaders(headers.filter((_, idx) => idx !== i))
  const updateHeader = (i: number, field: keyof HeaderPair, val: string | boolean) => {
    const next = [...headers]
    ;(next[i] as any)[field] = val
    setHeaders(next)
  }

  const handleSend = async () => {
    if (!url) return
    setSending(true)
    setResponse(null)
    try {
      const reqHeaders: Record<string, string> = {}
      headers.filter((h) => h.enabled && h.key).forEach((h) => { reqHeaders[h.key] = h.value })

      if (authType === 'bearer' && authToken) reqHeaders['Authorization'] = `Bearer ${authToken}`
      else if (authType === 'apikey' && authKey) reqHeaders[authKey] = authKeyValue
      else if (authType === 'basic') reqHeaders['Authorization'] = `Basic ${btoa(`${basicUser}:${basicPass}`)}`

      const result = await window.omega.repeater.send({
        method, url, headers: Object.entries(reqHeaders).map(([k, v]) => `${k}: ${v}`).join('\n'),
        body: bodyType !== 'none' ? body : null
      })
      if (result.success && result.data) {
        const r = result.data as any
        setResponse({
          status: r.statusCode || 0, statusText: r.statusText || '', headers: r.headers ? (typeof r.headers === 'string' ? parseHeaders(r.headers) : r.headers) : {},
          body: r.body || '', duration: r.duration || 0, size: r.size || 0
        })
      }
    } catch { /* handled */ }
    setSending(false)
  }

  const parseHeaders = (raw: string): Record<string, string> => {
    const result: Record<string, string> = {}
    raw.split('\n').forEach((line) => { const [k, ...v] = line.split(':'); if (k) result[k.trim()] = v.join(':').trim() })
    return result
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">API Tester</h1>
      </div>

      {/* URL bar */}
      <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
        <select value={method} onChange={(e) => setMethod(e.target.value)}
          className="px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono font-bold text-green-400 focus:outline-none">
          {methods.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.example.com/v1/resource"
          className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          onKeyDown={(e) => e.key === 'Enter' && handleSend()} />
        <button onClick={handleSend} disabled={!url || sending}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
          <Send size={12} /> {sending ? 'Sending...' : 'Send'}
        </button>
      </div>

      <div className="flex-1 grid grid-cols-2 divide-x divide-border overflow-hidden">
        {/* Request */}
        <div className="flex flex-col overflow-hidden">
          {/* Auth */}
          <div className="p-3 border-b border-border">
            <div className="flex items-center gap-2 mb-2">
              <Key size={12} className="text-text-muted" />
              <span className="text-2xs font-medium text-text-secondary">Authentication</span>
            </div>
            <div className="flex gap-1 mb-2">
              {(['none', 'bearer', 'apikey', 'basic'] as const).map((t) => (
                <button key={t} onClick={() => setAuthType(t)}
                  className={cn('px-2 py-1 text-2xs rounded capitalize', authType === t ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted')}>
                  {t === 'apikey' ? 'API Key' : t}
                </button>
              ))}
            </div>
            {authType === 'bearer' && (
              <input type="text" value={authToken} onChange={(e) => setAuthToken(e.target.value)} placeholder="Bearer token"
                className="w-full px-2 py-1 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
            )}
            {authType === 'apikey' && (
              <div className="flex gap-2">
                <input type="text" value={authKey} onChange={(e) => setAuthKey(e.target.value)} placeholder="Header name"
                  className="flex-1 px-2 py-1 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
                <input type="text" value={authKeyValue} onChange={(e) => setAuthKeyValue(e.target.value)} placeholder="Key value"
                  className="flex-1 px-2 py-1 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
              </div>
            )}
            {authType === 'basic' && (
              <div className="flex gap-2">
                <input type="text" value={basicUser} onChange={(e) => setBasicUser(e.target.value)} placeholder="Username"
                  className="flex-1 px-2 py-1 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
                <input type="password" value={basicPass} onChange={(e) => setBasicPass(e.target.value)} placeholder="Password"
                  className="flex-1 px-2 py-1 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
              </div>
            )}
          </div>

          {/* Headers */}
          <div className="p-3 border-b border-border">
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xs font-medium text-text-secondary">Headers</span>
              <button onClick={addHeader} className="p-0.5 text-text-muted hover:text-accent"><Plus size={12} /></button>
            </div>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {headers.map((h, i) => (
                <div key={i} className="flex items-center gap-1">
                  <input type="checkbox" checked={h.enabled} onChange={(e) => updateHeader(i, 'enabled', e.target.checked)} className="rounded" />
                  <input type="text" value={h.key} onChange={(e) => updateHeader(i, 'key', e.target.value)} placeholder="Header"
                    className="flex-1 px-2 py-0.5 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
                  <input type="text" value={h.value} onChange={(e) => updateHeader(i, 'value', e.target.value)} placeholder="Value"
                    className="flex-1 px-2 py-0.5 bg-surface-2 border border-border rounded text-2xs font-mono text-text-primary placeholder-text-muted focus:outline-none" />
                  <button onClick={() => removeHeader(i)} className="p-0.5 text-text-muted hover:text-red-400"><X size={10} /></button>
                </div>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border bg-surface-2">
              {(['none', 'json', 'form', 'raw'] as const).map((t) => (
                <button key={t} onClick={() => setBodyType(t)}
                  className={cn('px-2 py-0.5 text-2xs rounded capitalize', bodyType === t ? 'bg-accent text-white' : 'text-text-muted hover:bg-surface-3')}>
                  {t}
                </button>
              ))}
            </div>
            {bodyType !== 'none' && (
              <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={bodyType === 'json' ? '{\n  "key": "value"\n}' : 'Request body...'}
                className="flex-1 p-3 bg-surface-0 font-mono text-xs text-text-primary resize-none focus:outline-none" spellCheck={false} />
            )}
          </div>
        </div>

        {/* Response */}
        <div className="flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-surface-2">
            <span className="text-2xs font-medium text-text-muted">Response</span>
            {response && (
              <>
                <span className={cn('text-2xs font-bold font-mono',
                  response.status < 300 ? 'text-green-400' : response.status < 400 ? 'text-blue-400' : response.status < 500 ? 'text-orange-400' : 'text-red-400'
                )}>{response.status} {response.statusText}</span>
                <span className="ml-auto text-2xs text-text-muted flex items-center gap-3">
                  <span><Clock size={10} className="inline mr-0.5" />{response.duration}ms</span>
                  <span>{response.size} bytes</span>
                </span>
              </>
            )}
          </div>
          {response && (
            <div className="flex border-b border-border">
              {(['body', 'headers', 'cookies'] as const).map((tab) => (
                <button key={tab} onClick={() => setResponseTab(tab)}
                  className={cn('px-3 py-1.5 text-2xs font-medium capitalize border-b-2',
                    responseTab === tab ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-secondary')}>
                  {tab}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto">
            {sending ? (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">Sending request...</div>
            ) : response ? (
              <pre className="p-3 font-mono text-xs text-text-secondary whitespace-pre-wrap">
                {responseTab === 'body' && response.body}
                {responseTab === 'headers' && Object.entries(response.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}
                {responseTab === 'cookies' && Object.entries(response.headers).filter(([k]) => k.toLowerCase() === 'set-cookie').map(([, v]) => v).join('\n') || 'No cookies in response'}
              </pre>
            ) : (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">Send a request to see the response</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
