export interface CheatEntry {
  id: number
  payload: string
  category: string
  subcategory: string
  source: string
  tags: string[]
  severity?: 'critical' | 'high' | 'medium' | 'low' | 'info'
}

export interface CheatCategory {
  name: string
  icon: string
  count: number
  subcategories: string[]
  description: string
}

import compiledPayloads from './payloads/compiled_payloads.json'
import referencePayloads from './payloads/reference_payloads.json'
import wafSignatures from './payloads/wafSignatures.json'

export function encodeHTML(str: string): string {
  return [...str].map(c => `&#${c.charCodeAt(0)};`).join('')
}
export function encodeHex(str: string): string {
  return [...str].map(c => `&#x${c.charCodeAt(0).toString(16)};`).join('')
}
export function encodeURL(str: string): string {
  return encodeURIComponent(str)
}
export function encodeDoubleURL(str: string): string {
  return encodeURIComponent(encodeURIComponent(str))
}
export function encodeUnicode(str: string): string {
  return [...str].map(c => `\\u${('0000' + c.charCodeAt(0).toString(16)).slice(-4)}`).join('')
}
export function encodeBase64(str: string): string {
  return btoa(str)
}
export function encodeJSCharCode(str: string): string {
  return `String.fromCharCode(${[...str].map(c => c.charCodeAt(0)).join(',')})`
}
export function encodeHexJS(str: string): string {
  return [...str].map(c => `\\x${('00' + c.charCodeAt(0).toString(16)).slice(-2)}`).join('')
}
export function encodeOctalJS(str: string): string {
  return [...str].map(c => `\\${c.charCodeAt(0).toString(8)}`).join('')
}

export const ENCODERS: Record<string, (s: string) => string> = {
  'HTML Entities (Decimal)': encodeHTML,
  'HTML Entities (Hex)': encodeHex,
  'URL Encode': encodeURL,
  'Double URL Encode': encodeDoubleURL,
  'Unicode Escape': encodeUnicode,
  'Base64': encodeBase64,
  'JS String.fromCharCode': encodeJSCharCode,
  'JS Hex Escape': encodeHexJS,
  'JS Octal Escape': encodeOctalJS,
}

function categorizeXSS(payload: string): string {
  const p = payload.toLowerCase()
  if (p.includes('onerror') || p.includes('onload') || p.includes('onmouse') || p.includes('onfocus') || p.includes('onclick') || p.includes('ontoggle')) return 'Event Handlers'
  if (p.includes('&#') || p.includes('%3c') || p.includes('\\u00') || p.includes('\\x') || p.includes('fromcharcode')) return 'Encoded'
  if (/[A-Z][a-z][A-Z]/.test(payload) || p.includes('/**/')) return 'Filter Bypass'
  if (p.includes('<svg')) return 'SVG'
  if (p.includes('<img')) return 'Image Tag'
  if (p.includes('<script')) return 'Script Tag'
  if (p.includes('<iframe') || p.includes('srcdoc')) return 'Iframe'
  if (p.includes('javascript:')) return 'Protocol Handler'
  return 'General'
}

function categorizeSQLi(payload: string): string {
  const p = payload.toLowerCase()
  if (p.includes('union') && p.includes('select')) return 'UNION Based'
  if (p.includes('sleep') || p.includes('waitfor') || p.includes('benchmark') || p.includes('pg_sleep')) return 'Time Based Blind'
  if (p.includes('and 1=1') || p.includes('and 1=2') || p.includes('or 1=1')) return 'Boolean Blind'
  if (p.includes('extractvalue') || p.includes('updatexml') || p.includes('convert(')) return 'Error Based'
  if (p.includes('information_schema') || p.includes('pg_tables') || p.includes('sqlite_master')) return 'Enumeration'
  if (p.includes("' or") || p.includes("'--") || p.includes('admin')) return 'Auth Bypass'
  return 'General'
}

function categorizeCmdI(payload: string): string {
  const p = payload.toLowerCase()
  if (p.includes('/dev/tcp') || p.includes('mkfifo') || p.includes('socket')) return 'Reverse Shell'
  if (p.includes('${ifs}') || p.includes("c'a't") || p.includes('{cat,')) return 'Filter Bypass'
  if (p.includes('nslookup') || p.includes('curl') || p.includes('wget')) return 'Exfiltration'
  if (p.includes('sleep') || p.includes('ping -c')) return 'Blind'
  return 'Basic'
}

function categorizeLFI(payload: string): string {
  const p = payload.toLowerCase()
  if (p.includes('php://') || p.includes('expect://') || p.includes('data://')) return 'PHP Wrappers'
  if (p.includes('windows') || p.includes('\\')) return 'Windows'
  if (p.includes('%00')) return 'Null Byte'
  if (p.includes('%252f') || p.includes('%c0%af')) return 'Encoded'
  if (p.includes('/etc/passwd') || p.includes('/etc/shadow')) return 'Linux System Files'
  if (p.includes('/proc/')) return 'Proc Filesystem'
  return 'General'
}

function getSeverity(category: string, payload: string): CheatEntry['severity'] {
  const p = payload.toLowerCase()
  if (p.includes('shell') || p.includes('exec') || p.includes('system(')) return 'critical'
  if (p.includes('cookie') || p.includes('password') || p.includes('/etc/shadow')) return 'critical'
  if (category === 'Command Injection') return 'critical'
  if (category === 'XSS' || category === 'SQL Injection') return 'high'
  if (category === 'Path Traversal') return 'high'
  return 'medium'
}

function getTags(category: string, payload: string): string[] {
  const tags: string[] = []
  const p = payload.toLowerCase()
  if (p.includes('mysql') || p.includes('@@version')) tags.push('mysql')
  if (p.includes('waitfor') || p.includes('xp_')) tags.push('mssql')
  if (p.includes('pg_')) tags.push('postgresql')
  if (p.includes('sqlite')) tags.push('sqlite')
  if (p.includes('bypass')) tags.push('waf-bypass')
  if (p.includes('&#') || p.includes('%')) tags.push('encoded')
  return tags
}

let idCounter = 1

const xssEntries: CheatEntry[] = (compiledPayloads.xss as string[]).map(payload => ({
  id: idCounter++, payload, category: 'XSS', subcategory: categorizeXSS(payload),
  source: 'PayloadsAllTheThings / SecLists / XSStrike',
  tags: ['xss', ...getTags('XSS', payload)], severity: getSeverity('XSS', payload) as CheatEntry['severity'],
}))

const sqliEntries: CheatEntry[] = (compiledPayloads.sqli as string[]).map(payload => ({
  id: idCounter++, payload, category: 'SQL Injection', subcategory: categorizeSQLi(payload),
  source: 'PayloadsAllTheThings / SecLists',
  tags: ['sqli', ...getTags('SQL Injection', payload)], severity: getSeverity('SQL Injection', payload) as CheatEntry['severity'],
}))

const cmdiEntries: CheatEntry[] = (compiledPayloads.cmdi as string[]).map(payload => ({
  id: idCounter++, payload, category: 'Command Injection', subcategory: categorizeCmdI(payload),
  source: 'PayloadsAllTheThings / SecLists',
  tags: ['cmdi', ...getTags('Command Injection', payload)], severity: getSeverity('Command Injection', payload) as CheatEntry['severity'],
}))

const lfiEntries: CheatEntry[] = (compiledPayloads.lfi as string[]).map(payload => ({
  id: idCounter++, payload, category: 'Path Traversal', subcategory: categorizeLFI(payload),
  source: 'SecLists',
  tags: ['lfi', ...getTags('Path Traversal', payload)], severity: getSeverity('Path Traversal', payload) as CheatEntry['severity'],
}))

const refData = referencePayloads as Record<string, string[]>
const refEntries: CheatEntry[] = []
const refMap: Record<string, { cat: string; sub: string }> = {
  SSRF: { cat: 'SSRF', sub: 'General' },
  XXE: { cat: 'XXE', sub: 'General' },
  SSTI_Python: { cat: 'SSTI', sub: 'Python (Jinja2/Mako)' },
  SSTI_Java: { cat: 'SSTI', sub: 'Java (Freemarker/Velocity)' },
  SSTI_JS: { cat: 'SSTI', sub: 'JavaScript (Handlebars/Pug)' },
  SSTI_PHP: { cat: 'SSTI', sub: 'PHP (Twig/Smarty)' },
  SQLMap: { cat: 'SQLMap', sub: 'Commands' },
  MySQL: { cat: 'SQL Injection', sub: 'MySQL Advanced' },
  MSSQL: { cat: 'SQL Injection', sub: 'MSSQL Advanced' },
  PostgreSQL: { cat: 'SQL Injection', sub: 'PostgreSQL Advanced' },
  SQLite: { cat: 'SQL Injection', sub: 'SQLite Advanced' },
  Command_Injection: { cat: 'Command Injection', sub: 'Advanced' },
  XSS_WAF_Bypass: { cat: 'XSS', sub: 'WAF Bypass' },
  XSS_Filter_Bypass: { cat: 'XSS', sub: 'Filter Bypass Reference' },
  CSP_Bypass: { cat: 'XSS', sub: 'CSP Bypass' },
  XSS_Polyglot: { cat: 'XSS', sub: 'Polyglot' },
  XSS_Angular: { cat: 'XSS', sub: 'Angular' },
}

for (const [key, payloads] of Object.entries(refData)) {
  const mapping = refMap[key]
  if (!mapping) continue
  for (const payload of payloads) {
    refEntries.push({
      id: idCounter++, payload, category: mapping.cat, subcategory: mapping.sub,
      source: 'PayloadsAllTheThings', tags: [mapping.cat.toLowerCase().replace(/\s+/g, '-')], severity: 'high',
    })
  }
}

export const ALL_CHEATSHEETS: CheatEntry[] = [
  ...xssEntries, ...sqliEntries, ...cmdiEntries, ...lfiEntries, ...refEntries,
]

export const TOTAL_PAYLOADS = ALL_CHEATSHEETS.length

export const CATEGORIES: CheatCategory[] = [
  { name: 'XSS', icon: 'code', count: xssEntries.length + refEntries.filter(e => e.category === 'XSS').length,
    subcategories: [...new Set([...xssEntries.map(e => e.subcategory), ...refEntries.filter(e => e.category === 'XSS').map(e => e.subcategory)])],
    description: `${compiledPayloads.xss_total} unique XSS payloads from PortSwigger, XSStrike, BruteLogic, JHADDIX, SecLists` },
  { name: 'SQL Injection', icon: 'database', count: sqliEntries.length + refEntries.filter(e => e.category === 'SQL Injection').length,
    subcategories: [...new Set([...sqliEntries.map(e => e.subcategory), ...refEntries.filter(e => e.category === 'SQL Injection').map(e => e.subcategory)])],
    description: `${compiledPayloads.sqli_total} payloads for MySQL, MSSQL, PostgreSQL, SQLite, Oracle` },
  { name: 'SQLMap', icon: 'terminal', count: refEntries.filter(e => e.category === 'SQLMap').length,
    subcategories: ['Commands'], description: 'SQLMap commands, tamper scripts, and advanced options' },
  { name: 'Command Injection', icon: 'terminal-square', count: cmdiEntries.length + refEntries.filter(e => e.category === 'Command Injection').length,
    subcategories: [...new Set([...cmdiEntries.map(e => e.subcategory), ...refEntries.filter(e => e.category === 'Command Injection').map(e => e.subcategory)])],
    description: `${compiledPayloads.cmdi_total} payloads with reverse shells, filter bypasses, blind techniques` },
  { name: 'Path Traversal', icon: 'folder-open', count: lfiEntries.length,
    subcategories: [...new Set(lfiEntries.map(e => e.subcategory))],
    description: `${compiledPayloads.lfi_total} LFI/RFI payloads for Linux, Windows, PHP wrappers` },
  { name: 'SSRF', icon: 'globe', count: refEntries.filter(e => e.category === 'SSRF').length,
    subcategories: ['General'], description: 'AWS/GCP/Azure metadata, internal service access, protocol smuggling' },
  { name: 'XXE', icon: 'file-code', count: refEntries.filter(e => e.category === 'XXE').length,
    subcategories: ['General'], description: 'XML External Entity payloads, OOB exfiltration, blind XXE' },
  { name: 'SSTI', icon: 'braces', count: refEntries.filter(e => e.category === 'SSTI').length,
    subcategories: [...new Set(refEntries.filter(e => e.category === 'SSTI').map(e => e.subcategory))],
    description: 'Server-Side Template Injection for Jinja2, Twig, Freemarker, Handlebars' },
]

export const PAYLOAD_SOURCES = {
  'PayloadsAllTheThings': 'https://github.com/swisskyrepo/PayloadsAllTheThings',
  'SecLists': 'https://github.com/danielmiessler/SecLists',
  'XSStrike': 'https://github.com/s0md3v/XSStrike',
}

export const WAF_SIGNATURES = wafSignatures as Record<string, string>

export function searchCheatSheets(query: string, category?: string, subcategory?: string, limit = 200): CheatEntry[] {
  let results = ALL_CHEATSHEETS
  if (category) results = results.filter(e => e.category === category)
  if (subcategory) results = results.filter(e => e.subcategory === subcategory)
  if (query) {
    const q = query.toLowerCase()
    results = results.filter(e =>
      e.payload.toLowerCase().includes(q) ||
      e.subcategory.toLowerCase().includes(q) ||
      e.tags.some(t => t.includes(q))
    )
  }
  return results.slice(0, limit)
}
