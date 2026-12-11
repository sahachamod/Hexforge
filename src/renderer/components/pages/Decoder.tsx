import React, { useState, useCallback } from 'react'
import { ArrowDown, Copy, Trash2, RotateCcw, ArrowUpDown, Sparkles } from 'lucide-react'
import { cn } from '../../lib/utils'

type EncodingType =
  | 'url' | 'url-full' | 'base64' | 'base64url' | 'html' | 'hex' | 'octal'
  | 'binary' | 'ascii' | 'unicode' | 'unicode-full' | 'json' | 'xml'
  | 'jwt' | 'md5' | 'sha1' | 'sha256' | 'sha512'
  | 'rot13' | 'reverse' | 'lower' | 'upper' | 'length'

const OPERATIONS: { id: EncodingType; label: string; category: string }[] = [
  { id: 'url', label: 'URL', category: 'Encoding' },
  { id: 'url-full', label: 'URL (all chars)', category: 'Encoding' },
  { id: 'base64', label: 'Base64', category: 'Encoding' },
  { id: 'base64url', label: 'Base64 URL-safe', category: 'Encoding' },
  { id: 'html', label: 'HTML Entities', category: 'Encoding' },
  { id: 'hex', label: 'Hex', category: 'Encoding' },
  { id: 'octal', label: 'Octal', category: 'Encoding' },
  { id: 'binary', label: 'Binary', category: 'Encoding' },
  { id: 'ascii', label: 'ASCII (decimal)', category: 'Encoding' },
  { id: 'unicode', label: 'Unicode \\uXXXX', category: 'Encoding' },
  { id: 'unicode-full', label: 'Unicode \\u{XXXXX}', category: 'Encoding' },
  { id: 'json', label: 'JSON Beautify', category: 'Format' },
  { id: 'xml', label: 'XML Beautify', category: 'Format' },
  { id: 'jwt', label: 'JWT Decode', category: 'Inspect' },
  { id: 'md5', label: 'MD5', category: 'Hash' },
  { id: 'sha1', label: 'SHA-1', category: 'Hash' },
  { id: 'sha256', label: 'SHA-256', category: 'Hash' },
  { id: 'sha512', label: 'SHA-512', category: 'Hash' },
  { id: 'rot13', label: 'ROT13', category: 'Transform' },
  { id: 'reverse', label: 'Reverse', category: 'Transform' },
  { id: 'lower', label: 'Lowercase', category: 'Transform' },
  { id: 'upper', label: 'Uppercase', category: 'Transform' },
  { id: 'length', label: 'Length/Stats', category: 'Inspect' },
]

async function hashDigest(algo: string, input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const hash = await crypto.subtle.digest(algo, data)
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function encode(type: EncodingType, input: string): Promise<string> {
  try {
    switch (type) {
      case 'url': return encodeURIComponent(input)
      case 'url-full': return Array.from(input).map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join('')
      case 'base64': return btoa(unescape(encodeURIComponent(input)))
      case 'base64url': return btoa(unescape(encodeURIComponent(input))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
      case 'html': return input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
      case 'hex': return Array.from(new TextEncoder().encode(input)).map(b => b.toString(16).padStart(2, '0')).join('')
      case 'octal': return Array.from(new TextEncoder().encode(input)).map(b => '\\' + b.toString(8).padStart(3, '0')).join('')
      case 'binary': return Array.from(new TextEncoder().encode(input)).map(b => b.toString(2).padStart(8, '0')).join(' ')
      case 'ascii': return Array.from(input).map(c => c.charCodeAt(0)).join(' ')
      case 'unicode': return Array.from(input).map(c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')).join('')
      case 'unicode-full': return Array.from(input).map(c => '\\u{' + c.codePointAt(0)!.toString(16) + '}').join('')
      case 'json': return JSON.stringify(JSON.parse(input), null, 2)
      case 'xml': {
        let indent = 0
        return input.replace(/>\s*</g, '>\n<').split('\n').map(line => {
          line = line.trim()
          if (line.startsWith('</')) indent = Math.max(0, indent - 1)
          const result = '  '.repeat(indent) + line
          if (line.startsWith('<') && !line.startsWith('</') && !line.startsWith('<?') && !line.endsWith('/>') && !line.includes('</')) indent++
          return result
        }).join('\n')
      }
      case 'jwt': {
        const parts = input.trim().split('.')
        if (parts.length < 2) return 'Invalid JWT — expected header.payload.signature'
        const b64dec = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))
        const header = JSON.parse(b64dec(parts[0]))
        const payload = JSON.parse(b64dec(parts[1]))
        return `HEADER:\n${JSON.stringify(header, null, 2)}\n\nPAYLOAD:\n${JSON.stringify(payload, null, 2)}\n\nSIGNATURE:\n${parts[2] || '(none)'}\n\nIssued: ${payload.iat ? new Date(payload.iat * 1000).toISOString() : 'N/A'}\nExpires: ${payload.exp ? new Date(payload.exp * 1000).toISOString() : 'N/A'}`
      }
      case 'md5': return 'MD5 not available via Web Crypto API. Use SHA-256 instead.'
      case 'sha1': return await hashDigest('SHA-1', input)
      case 'sha256': return await hashDigest('SHA-256', input)
      case 'sha512': return await hashDigest('SHA-512', input)
      case 'rot13': return input.replace(/[a-zA-Z]/g, c => {
        const base = c <= 'Z' ? 65 : 97
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base)
      })
      case 'reverse': return [...input].reverse().join('')
      case 'lower': return input.toLowerCase()
      case 'upper': return input.toUpperCase()
      case 'length': {
        const bytes = new TextEncoder().encode(input).length
        const words = input.trim().split(/\s+/).filter(Boolean).length
        const lines = input.split('\n').length
        const unique = new Set(input).size
        return `Characters: ${input.length}\nBytes (UTF-8): ${bytes}\nWords: ${words}\nLines: ${lines}\nUnique chars: ${unique}`
      }
      default: return `[${type} not supported]`
    }
  } catch (e) {
    return `Error: ${e instanceof Error ? e.message : String(e)}`
  }
}

async function decode(type: EncodingType, input: string): Promise<string> {
  try {
    switch (type) {
      case 'url':
      case 'url-full': return decodeURIComponent(input.replace(/%(?![0-9a-fA-F]{2})/g, '%25'))
      case 'base64': return decodeURIComponent(escape(atob(input)))
      case 'base64url': {
        let s = input.replace(/-/g, '+').replace(/_/g, '/')
        while (s.length % 4) s += '='
        return decodeURIComponent(escape(atob(s)))
      }
      case 'html': {
        const el = document.createElement('textarea')
        el.innerHTML = input
        return el.value
      }
      case 'hex': {
        const clean = input.replace(/\s|0x|\\x/g, '')
        const bytes = clean.match(/.{1,2}/g)?.map(h => parseInt(h, 16)) || []
        return new TextDecoder().decode(new Uint8Array(bytes))
      }
      case 'octal': {
        const parts = input.replace(/\\/g, ' ').trim().split(/\s+/)
        const bytes = parts.map(o => parseInt(o, 8))
        return new TextDecoder().decode(new Uint8Array(bytes))
      }
      case 'binary': {
        const parts = input.trim().split(/\s+/)
        const bytes = parts.map(b => parseInt(b, 2))
        return new TextDecoder().decode(new Uint8Array(bytes))
      }
      case 'ascii': {
        return input.trim().split(/\s+/).map(n => String.fromCharCode(parseInt(n, 10))).join('')
      }
      case 'unicode':
      case 'unicode-full': {
        return input.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})/g, (_, p1, p2) =>
          String.fromCodePoint(parseInt(p1 || p2, 16))
        )
      }
      case 'rot13': return encode('rot13', input)
      case 'reverse': return [...input].reverse().join('')
      default: return encode(type, input)
    }
  } catch (e) {
    return `Error: ${e instanceof Error ? e.message : String(e)}`
  }
}

const HASH_TYPES = new Set<EncodingType>(['md5', 'sha1', 'sha256', 'sha512'])
const ONE_WAY = new Set<EncodingType>([...HASH_TYPES, 'length'])

interface SmartDecodeStep {
  label: string
  value: string
}

function isBase64(s: string): boolean {
  if (s.length < 4) return false
  return /^[A-Za-z0-9+/\-_]+={0,2}$/.test(s.replace(/\s/g, ''))
}

function isUrlEncoded(s: string): boolean {
  return /%[0-9a-fA-F]{2}/.test(s)
}

function isHtmlEncoded(s: string): boolean {
  return /&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(s)
}

function isHexEncoded(s: string): boolean {
  return /^(?:0x)?[0-9a-fA-F]{2}(?:\s+(?:0x)?[0-9a-fA-F]{2}){3,}$/.test(s.trim())
}

function isUnicodeEncoded(s: string): boolean {
  return /\\u(?:\{[0-9a-fA-F]+\}|[0-9a-fA-F]{4})/.test(s)
}

function isJwt(s: string): boolean {
  const parts = s.trim().split('.')
  return parts.length === 3 && parts.every(p => /^[A-Za-z0-9_-]+$/.test(p))
}

async function smartDecode(input: string): Promise<SmartDecodeStep[]> {
  const steps: SmartDecodeStep[] = [{ label: 'Original', value: input }]
  let current = input
  const seen = new Set<string>([current])

  for (let i = 0; i < 10; i++) {
    let decoded: string | null = null
    let label = ''

    if (isJwt(current)) {
      decoded = await encode('jwt', current)
      label = 'JWT Decoded'
    } else if (isUnicodeEncoded(current)) {
      decoded = await decode('unicode', current)
      label = 'Unicode Decoded'
    } else if (isHtmlEncoded(current)) {
      decoded = await decode('html', current)
      label = 'HTML Entity Decoded'
    } else if (isUrlEncoded(current)) {
      decoded = await decode('url', current)
      label = 'URL Decoded'
    } else if (isHexEncoded(current)) {
      decoded = await decode('hex', current)
      label = 'Hex Decoded'
    } else if (isBase64(current) && current.length >= 4) {
      try {
        decoded = await decode('base64', current)
        if (decoded && /[\x00-\x08\x0E-\x1F]/.test(decoded)) decoded = null
        else label = 'Base64 Decoded'
      } catch { decoded = null }
    }

    if (!decoded || decoded === current || seen.has(decoded)) break
    seen.add(decoded)
    steps.push({ label: `Step ${i + 1}: ${label}`, value: decoded })
    current = decoded
  }

  if (steps.length === 1) steps.push({ label: 'Result', value: 'No encoding detected — input appears to be plaintext' })
  return steps
}

export function Decoder() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [operation, setOperation] = useState<EncodingType>('base64')
  const [direction, setDirection] = useState<'encode' | 'decode'>('encode')
  const [processing, setProcessing] = useState(false)
  const [smartSteps, setSmartSteps] = useState<SmartDecodeStep[]>([])

  const handleSmartDecode = useCallback(async () => {
    if (!input) return
    setProcessing(true)
    try {
      const steps = await smartDecode(input)
      setSmartSteps(steps)
      setOutput(steps[steps.length - 1].value)
    } finally {
      setProcessing(false)
    }
  }, [input])

  const apply = useCallback(async () => {
    setSmartSteps([])
    setProcessing(true)
    try {
      const result = direction === 'encode'
        ? await encode(operation, input)
        : await decode(operation, input)
      setOutput(result)
    } finally {
      setProcessing(false)
    }
  }, [input, operation, direction])

  const swap = useCallback(() => {
    setInput(output)
    setOutput(input)
  }, [input, output])

  const categories = [...new Set(OPERATIONS.map(o => o.category))]

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <h1 className="text-sm font-semibold text-text-primary">Decoder</h1>
        <span className="text-2xs text-text-muted">{OPERATIONS.length} operations</span>
      </div>

      <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto">
        {/* Input */}
        <div className="flex-1 min-h-[150px]">
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-text-secondary">Input</label>
            <div className="flex items-center gap-1">
              <button onClick={() => navigator.clipboard.readText().then(setInput)} className="text-text-muted hover:text-text-secondary p-1 text-2xs">Paste</button>
              <button onClick={() => setInput('')} className="text-text-muted hover:text-text-secondary p-1">
                <Trash2 size={12} />
              </button>
            </div>
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter text to encode/decode/hash..."
            className="w-full h-full min-h-[120px] p-3 bg-surface-1 border border-border rounded-md font-mono text-xs text-text-primary resize-none focus:outline-none focus:border-accent"
            spellCheck={false}
          />
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={operation}
            onChange={(e) => setOperation(e.target.value as EncodingType)}
            className="px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            {categories.map(cat => (
              <optgroup key={cat} label={cat}>
                {OPERATIONS.filter(o => o.category === cat).map(op => (
                  <option key={op.id} value={op.id}>{op.label}</option>
                ))}
              </optgroup>
            ))}
          </select>

          {!ONE_WAY.has(operation) && (
            <div className="flex border border-border rounded-md overflow-hidden">
              <button
                onClick={() => setDirection('encode')}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium transition-colors',
                  direction === 'encode' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3'
                )}
              >
                Encode
              </button>
              <button
                onClick={() => setDirection('decode')}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium transition-colors',
                  direction === 'decode' ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3'
                )}
              >
                Decode
              </button>
            </div>
          )}

          <button
            onClick={apply}
            disabled={processing || !input}
            className={cn(
              'flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors',
              (processing || !input) && 'opacity-50 cursor-not-allowed'
            )}
          >
            <ArrowDown size={12} />
            {processing ? 'Processing...' : 'Apply'}
          </button>

          {!ONE_WAY.has(operation) && (
            <button onClick={swap} className="flex items-center gap-1 px-2 py-1.5 text-text-muted hover:text-text-secondary text-xs">
              <ArrowUpDown size={12} /> Swap
            </button>
          )}

          <button onClick={() => { setInput(''); setOutput(''); setSmartSteps([]) }} className="flex items-center gap-1 px-2 py-1.5 text-text-muted hover:text-text-secondary text-xs">
            <RotateCcw size={12} /> Clear
          </button>

          <div className="w-px h-5 bg-border" />

          <button
            onClick={handleSmartDecode}
            disabled={processing || !input}
            className={cn(
              'flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-md text-xs font-medium transition-colors',
              (processing || !input) && 'opacity-50 cursor-not-allowed'
            )}
          >
            <Sparkles size={12} />
            Smart Decode
          </button>
        </div>

        {/* Smart Decode Steps */}
        {smartSteps.length > 1 && (
          <div className="bg-surface-1 border border-border rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-semibold text-text-secondary flex items-center gap-1.5"><Sparkles size={12} className="text-purple-400" /> Smart Decode Chain</h3>
            {smartSteps.map((step, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-2xs text-purple-400 font-medium whitespace-nowrap mt-0.5">{step.label}</span>
                <pre className="flex-1 text-2xs font-mono text-text-primary bg-surface-2 rounded p-1.5 overflow-x-auto whitespace-pre-wrap break-all">{step.value.substring(0, 500)}</pre>
              </div>
            ))}
          </div>
        )}

        {/* Output */}
        <div className="flex-1 min-h-[150px]">
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-text-secondary">Output</label>
            <button
              onClick={() => navigator.clipboard.writeText(output)}
              className="text-text-muted hover:text-text-secondary p-1"
            >
              <Copy size={12} />
            </button>
          </div>
          <textarea
            value={output}
            readOnly
            className="w-full h-full min-h-[120px] p-3 bg-surface-1 border border-border rounded-md font-mono text-xs text-text-primary resize-none focus:outline-none"
          />
        </div>
      </div>
    </div>
  )
}
