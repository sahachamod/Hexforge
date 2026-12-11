import React, { useState, useMemo } from 'react'
import { Copy, Check, FileCode, FileText, Table2, Binary } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface HttpRequestData {
  method: string
  url: string
  headers: Record<string, string>
  body?: string | null
}

export interface HttpResponseData {
  statusCode: number
  statusText: string
  headers: Record<string, string>
  body?: string | null
  duration?: number
  size?: number
}

interface RequestResponseViewerProps {
  request?: HttpRequestData | null
  response?: HttpResponseData | null
  showTabs?: boolean
  className?: string
  compact?: boolean
}

type ViewTab = 'pretty' | 'raw' | 'headers' | 'hex'

function statusColor(code: number): string {
  if (code < 200) return 'text-blue-400'
  if (code < 300) return 'text-green-400'
  if (code < 400) return 'text-cyan-400'
  if (code < 500) return 'text-orange-400'
  return 'text-red-400'
}

function statusBg(code: number): string {
  if (code < 200) return 'bg-blue-500/10'
  if (code < 300) return 'bg-green-500/10'
  if (code < 400) return 'bg-cyan-500/10'
  if (code < 500) return 'bg-orange-500/10'
  return 'bg-red-500/10'
}

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-2xs text-text-muted hover:text-text-secondary hover:bg-surface-3 transition-colors"
      title={label || 'Copy'}
    >
      {copied ? <Check size={10} className="text-green-400" /> : <Copy size={10} />}
      {label && <span>{copied ? 'Copied' : label}</span>}
    </button>
  )
}

function HeadersTable({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers)
  if (entries.length === 0) return <span className="text-text-muted text-xs italic">No headers</span>
  return (
    <table className="w-full text-xs font-mono">
      <thead>
        <tr className="border-b border-border-muted">
          <th className="text-left py-1 pr-4 text-text-muted font-medium w-48">Name</th>
          <th className="text-left py-1 text-text-muted font-medium">Value</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(([k, v], i) => (
          <tr key={i} className="border-b border-border-muted hover:bg-surface-2 transition-colors">
            <td className="py-1 pr-4 text-accent whitespace-nowrap">{k}</td>
            <td className="py-1 text-text-secondary break-all">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function prettyPrintBody(body: string, contentType?: string): { formatted: string; language: string } {
  const ct = (contentType || '').toLowerCase()
  if (ct.includes('json') || body.trimStart().startsWith('{') || body.trimStart().startsWith('[')) {
    try {
      return { formatted: JSON.stringify(JSON.parse(body), null, 2), language: 'json' }
    } catch { /* fall through */ }
  }
  if (ct.includes('xml') || ct.includes('html') || body.trimStart().startsWith('<')) {
    return { formatted: body, language: ct.includes('html') ? 'html' : 'xml' }
  }
  return { formatted: body, language: 'text' }
}

function hexDump(str: string): string {
  const lines: string[] = []
  const bytes = new TextEncoder().encode(str)
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const slice = bytes.slice(offset, offset + 16)
    const hex = Array.from(slice).map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(slice).map(b => (b >= 0x20 && b < 0x7f) ? String.fromCharCode(b) : '.').join('')
    lines.push(
      `${offset.toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  |${ascii}|`
    )
  }
  return lines.join('\n')
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function RawHttpRequest({ request }: { request: HttpRequestData }) {
  const url = (() => {
    try { return new URL(request.url) } catch { return null }
  })()
  const path = url ? `${url.pathname}${url.search}` : request.url
  const lines = [`${request.method} ${path} HTTP/1.1`]
  if (url?.host) lines.push(`Host: ${url.host}`)
  for (const [k, v] of Object.entries(request.headers)) {
    if (k.toLowerCase() !== 'host') lines.push(`${k}: ${v}`)
  }
  if (request.body) {
    lines.push('', request.body)
  }
  return lines.join('\r\n')
}

export function RequestViewer({ request, className }: { request: HttpRequestData; className?: string }) {
  const [tab, setTab] = useState<ViewTab>('headers')

  const rawText = useMemo(() => RawHttpRequest({ request }), [request])

  return (
    <div className={cn('flex flex-col h-full', className)}>
      <div className="flex items-center gap-1 px-2 py-1 border-b border-border bg-surface-2">
        <span className="text-2xs font-medium text-text-muted mr-2">Request</span>
        {(['headers', 'raw', 'hex'] as ViewTab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-2 py-0.5 rounded text-2xs font-medium transition-colors capitalize',
              tab === t ? 'bg-surface-3 text-text-primary' : 'text-text-muted hover:text-text-secondary'
            )}
          >{t}</button>
        ))}
        <div className="flex-1" />
        <CopyButton text={rawText} />
      </div>
      <div className="flex-1 overflow-auto p-2">
        {tab === 'headers' && (
          <div className="space-y-3">
            <div className="text-xs font-mono">
              <span className="text-green-400 font-bold">{request.method}</span>
              <span className="text-text-secondary ml-2">{request.url}</span>
            </div>
            <HeadersTable headers={request.headers} />
            {request.body && (
              <div>
                <div className="text-2xs text-text-muted font-medium mb-1">Body</div>
                <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap bg-surface-0 p-2 rounded border border-border-muted max-h-60 overflow-auto">
                  {prettyPrintBody(request.body, request.headers['content-type'] || request.headers['Content-Type']).formatted}
                </pre>
              </div>
            )}
          </div>
        )}
        {tab === 'raw' && (
          <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap">{rawText}</pre>
        )}
        {tab === 'hex' && (
          <pre className="text-2xs font-mono text-text-muted whitespace-pre leading-5">{hexDump(rawText)}</pre>
        )}
      </div>
    </div>
  )
}

export function ResponseViewer({ response, className }: { response: HttpResponseData | null; className?: string }) {
  const [tab, setTab] = useState<ViewTab>('pretty')

  if (!response) {
    return (
      <div className={cn('flex flex-col h-full', className)}>
        <div className="flex items-center px-2 py-1 border-b border-border bg-surface-2">
          <span className="text-2xs font-medium text-text-muted">Response</span>
        </div>
        <div className="flex-1 flex items-center justify-center text-text-muted text-xs">
          No response yet
        </div>
      </div>
    )
  }

  const contentType = response.headers['content-type'] || response.headers['Content-Type'] || ''
  const { formatted, language } = prettyPrintBody(response.body || '', contentType)

  const rawText = (() => {
    const lines = [`HTTP/1.1 ${response.statusCode} ${response.statusText}`]
    for (const [k, v] of Object.entries(response.headers)) {
      lines.push(`${k}: ${v}`)
    }
    if (response.body) lines.push('', response.body)
    return lines.join('\r\n')
  })()

  return (
    <div className={cn('flex flex-col h-full', className)}>
      <div className="flex items-center gap-1 px-2 py-1 border-b border-border bg-surface-2">
        <span className="text-2xs font-medium text-text-muted mr-1">Response</span>
        <span className={cn('px-1.5 py-0.5 rounded text-2xs font-bold', statusColor(response.statusCode), statusBg(response.statusCode))}>
          {response.statusCode} {response.statusText}
        </span>
        {response.duration != null && (
          <span className="text-2xs text-text-muted ml-2">{response.duration}ms</span>
        )}
        {response.size != null && (
          <span className="text-2xs text-text-muted ml-1">{formatSize(response.size)}</span>
        )}
        <div className="flex-1" />
        {(['pretty', 'headers', 'raw', 'hex'] as ViewTab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-2 py-0.5 rounded text-2xs font-medium transition-colors capitalize',
              tab === t ? 'bg-surface-3 text-text-primary' : 'text-text-muted hover:text-text-secondary'
            )}
          >{t}</button>
        ))}
        <CopyButton text={rawText} />
      </div>
      <div className="flex-1 overflow-auto p-2">
        {tab === 'pretty' && (
          <pre className={cn(
            'text-xs font-mono whitespace-pre-wrap',
            language === 'json' ? 'text-text-primary' : 'text-text-secondary'
          )}>
            {formatted || <span className="text-text-muted italic">Empty response body</span>}
          </pre>
        )}
        {tab === 'headers' && <HeadersTable headers={response.headers} />}
        {tab === 'raw' && (
          <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap">{rawText}</pre>
        )}
        {tab === 'hex' && (
          <pre className="text-2xs font-mono text-text-muted whitespace-pre leading-5">
            {hexDump(response.body || '')}
          </pre>
        )}
      </div>
    </div>
  )
}

export function RequestResponseViewer({
  request,
  response,
  showTabs = true,
  className,
  compact
}: RequestResponseViewerProps) {
  if (!request) return null

  return (
    <div className={cn('flex h-full', className)}>
      <div className="flex-1 border-r border-border overflow-hidden">
        <RequestViewer request={request} />
      </div>
      <div className="flex-1 overflow-hidden">
        <ResponseViewer response={response} />
      </div>
    </div>
  )
}
