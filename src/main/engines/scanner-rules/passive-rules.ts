import type { ScannerRule, ScanTransaction, ScanFinding } from './index'

function hdr(tx: ScanTransaction, name: string): string | undefined {
  if (!tx.responseHeaders) return undefined
  const lower = name.toLowerCase()
  for (const [k, v] of Object.entries(tx.responseHeaders)) {
    if (k.toLowerCase() === lower) return v
  }
  return undefined
}

function reqHdr(tx: ScanTransaction, name: string): string | undefined {
  const lower = name.toLowerCase()
  for (const [k, v] of Object.entries(tx.requestHeaders)) {
    if (k.toLowerCase() === lower) return v
  }
  return undefined
}

function isHtmlResponse(tx: ScanTransaction): boolean {
  const ct = tx.responseContentType || hdr(tx, 'content-type') || ''
  return ct.includes('text/html') || ct.includes('application/xhtml')
}

function getAllSetCookies(tx: ScanTransaction): string[] {
  if (!tx.responseHeaders) return []
  const result: string[] = []
  for (const [k, v] of Object.entries(tx.responseHeaders)) {
    if (k.toLowerCase() === 'set-cookie') {
      result.push(v)
    }
  }
  return result
}

function noFinding(): ScanFinding[] { return [] }

// ──────────────────────────────────────────────────────────────
//  SECURITY HEADERS
// ──────────────────────────────────────────────────────────────

const missingStrictTransportSecurity: ScannerRule = {
  id: 'passive-missing-hsts',
  name: 'Missing Strict-Transport-Security Header',
  description: 'The response does not include a Strict-Transport-Security header, which allows downgrade attacks.',
  category: 'Security Headers',
  cwe: 'CWE-319',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (tx.scheme !== 'https') return noFinding()
    if (!tx.responseHeaders) return noFinding()
    const val = hdr(tx, 'strict-transport-security')
    if (val) return noFinding()
    return [{
      found: true, severity: 'medium', confidence: 'certain',
      evidence: 'No Strict-Transport-Security header found in HTTPS response.',
      description: 'The server does not send HSTS headers. Browsers may access the site over plain HTTP, enabling man-in-the-middle attacks.',
      remediation: 'Add the Strict-Transport-Security header with an appropriate max-age, e.g. Strict-Transport-Security: max-age=31536000; includeSubDomains',
      affectedUrl: tx.url
    }]
  }
}

const hstsMaxAgeTooLow: ScannerRule = {
  id: 'passive-hsts-max-age-low',
  name: 'HSTS max-age Too Low',
  description: 'The HSTS max-age is set below 6 months (15768000 seconds).',
  category: 'Security Headers',
  cwe: 'CWE-319',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (tx.scheme !== 'https') return noFinding()
    const val = hdr(tx, 'strict-transport-security')
    if (!val) return noFinding()
    const match = /max-age\s*=\s*(\d+)/i.exec(val)
    if (!match) return noFinding()
    const maxAge = parseInt(match[1], 10)
    if (maxAge >= 15768000) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: `Strict-Transport-Security: ${val} (max-age=${maxAge}s = ${Math.round(maxAge/86400)} days)`,
      description: `HSTS max-age is ${maxAge} seconds (${Math.round(maxAge/86400)} days), which is below the recommended minimum of 6 months (15768000s). Short max-age windows leave the site vulnerable between visits.`,
      remediation: 'Set max-age to at least 15768000 (6 months), ideally 31536000 (1 year). Include includeSubDomains and consider preloading.',
      affectedUrl: tx.url
    }]
  }
}

const missingXContentTypeOptions: ScannerRule = {
  id: 'passive-missing-xcto',
  name: 'Missing X-Content-Type-Options Header',
  description: 'The response does not include X-Content-Type-Options: nosniff.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!tx.responseHeaders) return noFinding()
    const val = hdr(tx, 'x-content-type-options')
    if (val && val.toLowerCase().includes('nosniff')) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: `X-Content-Type-Options header: ${val || '(absent)'}`,
      description: 'The server does not send X-Content-Type-Options: nosniff. Browsers may MIME-sniff the response, potentially executing content as a different type.',
      remediation: 'Add the header: X-Content-Type-Options: nosniff',
      affectedUrl: tx.url
    }]
  }
}

const missingXFrameOptions: ScannerRule = {
  id: 'passive-missing-xfo',
  name: 'Missing X-Frame-Options Header',
  description: 'The HTML response lacks framing protection.',
  category: 'Security Headers',
  cwe: 'CWE-1021',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    if (!tx.responseHeaders) return noFinding()
    const xfo = hdr(tx, 'x-frame-options')
    const csp = hdr(tx, 'content-security-policy')
    if (xfo) return noFinding()
    if (csp && csp.includes('frame-ancestors')) return noFinding()
    return [{
      found: true, severity: 'medium', confidence: 'certain',
      evidence: 'No X-Frame-Options or CSP frame-ancestors directive found.',
      description: 'The page can be framed by other origins, making it susceptible to clickjacking attacks.',
      remediation: "Add X-Frame-Options: DENY (or SAMEORIGIN) or use Content-Security-Policy: frame-ancestors 'self'",
      affectedUrl: tx.url
    }]
  }
}

const missingCSP: ScannerRule = {
  id: 'passive-missing-csp',
  name: 'Missing Content-Security-Policy Header',
  description: 'The HTML response does not include a Content-Security-Policy header.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    if (!tx.responseHeaders) return noFinding()
    const val = hdr(tx, 'content-security-policy')
    if (val) return noFinding()
    return [{
      found: true, severity: 'medium', confidence: 'certain',
      evidence: 'No Content-Security-Policy header in HTML response.',
      description: 'Without CSP, the browser has no restrictions on where it can load resources from, increasing the risk of XSS and data injection attacks.',
      remediation: 'Implement a Content-Security-Policy header appropriate for the application.',
      affectedUrl: tx.url
    }]
  }
}

const cspReportOnly: ScannerRule = {
  id: 'passive-csp-report-only',
  name: 'Content-Security-Policy-Report-Only (Not Enforced)',
  description: 'CSP is in report-only mode and does not block attacks.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const val = hdr(tx, 'content-security-policy-report-only')
    if (!val) return noFinding()
    const enforced = hdr(tx, 'content-security-policy')
    if (enforced) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: `Content-Security-Policy-Report-Only: ${val.substring(0, 200)}`,
      description: 'The site uses CSP in report-only mode without an enforcing CSP header. Violations are reported but not blocked, providing no actual protection.',
      remediation: 'Move the policy from Content-Security-Policy-Report-Only to Content-Security-Policy once validated.',
      affectedUrl: tx.url
    }]
  }
}

const missingReferrerPolicy: ScannerRule = {
  id: 'passive-missing-referrer',
  name: 'Missing Referrer-Policy Header',
  description: 'The response does not include a Referrer-Policy header.',
  category: 'Security Headers',
  cwe: 'CWE-200',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    if (!tx.responseHeaders) return noFinding()
    const val = hdr(tx, 'referrer-policy')
    if (val) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: 'No Referrer-Policy header found.',
      description: 'Without Referrer-Policy, the browser may leak the full URL in the Referer header when navigating away.',
      remediation: 'Set Referrer-Policy: strict-origin-when-cross-origin or stricter.',
      affectedUrl: tx.url
    }]
  }
}

const unsafeReferrerPolicy: ScannerRule = {
  id: 'passive-unsafe-referrer',
  name: 'Unsafe Referrer-Policy Value',
  description: 'Referrer-Policy is set to an unsafe value that leaks full URLs.',
  category: 'Security Headers',
  cwe: 'CWE-200',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    const val = hdr(tx, 'referrer-policy')
    if (!val) return noFinding()
    const unsafe = ['unsafe-url', 'no-referrer-when-downgrade']
    if (!unsafe.includes(val.toLowerCase().trim())) return noFinding()
    return [{
      found: true, severity: 'medium', confidence: 'certain',
      evidence: `Referrer-Policy: ${val}`,
      description: `The Referrer-Policy "${val}" sends the full URL (including query parameters) to third-party origins, potentially leaking sensitive information like tokens or session IDs in URLs.`,
      remediation: 'Use a stricter policy: strict-origin-when-cross-origin, same-origin, or no-referrer.',
      affectedUrl: tx.url
    }]
  }
}

const missingPermissionsPolicy: ScannerRule = {
  id: 'passive-missing-permissions',
  name: 'Missing Permissions-Policy Header',
  description: 'The response does not include a Permissions-Policy header.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'info',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    if (!tx.responseHeaders) return noFinding()
    const val = hdr(tx, 'permissions-policy')
    if (val) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'certain',
      evidence: 'No Permissions-Policy header found.',
      description: 'The Permissions-Policy header controls which browser features (camera, mic, geolocation, etc.) the page may use.',
      remediation: 'Add a Permissions-Policy header to restrict unnecessary browser features.',
      affectedUrl: tx.url
    }]
  }
}

const missingCOOP: ScannerRule = {
  id: 'passive-missing-coop',
  name: 'Missing Cross-Origin-Opener-Policy Header',
  description: 'The response does not include Cross-Origin-Opener-Policy.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'info',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const val = hdr(tx, 'cross-origin-opener-policy')
    if (val) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'certain',
      evidence: 'No Cross-Origin-Opener-Policy header found.',
      description: 'Without COOP, the page may be referenced by cross-origin windows via window.opener, enabling Spectre-class side-channel attacks and navigation-based attacks.',
      remediation: 'Add Cross-Origin-Opener-Policy: same-origin to isolate the browsing context.',
      affectedUrl: tx.url
    }]
  }
}

const missingCORP: ScannerRule = {
  id: 'passive-missing-corp',
  name: 'Missing Cross-Origin-Resource-Policy Header',
  description: 'The response does not include Cross-Origin-Resource-Policy.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'info',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    const val = hdr(tx, 'cross-origin-resource-policy')
    if (val) return noFinding()
    if (isHtmlResponse(tx)) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'certain',
      evidence: 'No Cross-Origin-Resource-Policy header found on non-HTML resource.',
      description: 'Without CORP, the resource can be loaded cross-origin, potentially enabling Spectre-class data leaks via speculative execution.',
      remediation: 'Add Cross-Origin-Resource-Policy: same-origin (or same-site / cross-origin as needed).',
      affectedUrl: tx.url
    }]
  }
}

const missingCOEP: ScannerRule = {
  id: 'passive-missing-coep',
  name: 'Missing Cross-Origin-Embedder-Policy Header',
  description: 'The response does not include Cross-Origin-Embedder-Policy.',
  category: 'Security Headers',
  cwe: 'CWE-693',
  severity: 'info',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const val = hdr(tx, 'cross-origin-embedder-policy')
    if (val) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'certain',
      evidence: 'No Cross-Origin-Embedder-Policy header found.',
      description: 'Without COEP, the page cannot enable cross-origin isolation (SharedArrayBuffer, high-resolution timers), and embedded resources may leak data via Spectre attacks.',
      remediation: 'Add Cross-Origin-Embedder-Policy: require-corp to enable cross-origin isolation.',
      affectedUrl: tx.url
    }]
  }
}

const missingDNSPrefetchControl: ScannerRule = {
  id: 'passive-missing-dns-prefetch',
  name: 'Missing X-DNS-Prefetch-Control Header',
  description: 'DNS prefetching is not explicitly controlled.',
  category: 'Security Headers',
  cwe: 'CWE-200',
  severity: 'info',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const val = hdr(tx, 'x-dns-prefetch-control')
    if (val) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'certain',
      evidence: 'No X-DNS-Prefetch-Control header found.',
      description: 'Without X-DNS-Prefetch-Control: off, the browser may speculatively resolve DNS for all links on the page, leaking which domains are referenced to the DNS resolver.',
      remediation: 'Add X-DNS-Prefetch-Control: off for sensitive pages.',
      affectedUrl: tx.url
    }]
  }
}

const contentTypeCharsetMissing: ScannerRule = {
  id: 'passive-missing-charset',
  name: 'Content-Type Missing Charset',
  description: 'The HTML response Content-Type does not specify a character encoding.',
  category: 'Security Headers',
  cwe: 'CWE-436',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const ct = hdr(tx, 'content-type') || ''
    if (ct.toLowerCase().includes('charset=')) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: `Content-Type: ${ct}`,
      description: 'The Content-Type header does not specify a charset. The browser may guess the encoding, potentially enabling charset-based XSS attacks (e.g., UTF-7).',
      remediation: 'Add charset=utf-8 to the Content-Type header: Content-Type: text/html; charset=utf-8',
      affectedUrl: tx.url
    }]
  }
}

// ──────────────────────────────────────────────────────────────
//  COOKIES
// ──────────────────────────────────────────────────────────────

const cookieSecurity: ScannerRule = {
  id: 'passive-cookie-flags',
  name: 'Insecure Cookie Configuration',
  description: 'Cookies are set without recommended security flags.',
  category: 'Cookies',
  cwe: 'CWE-614',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!tx.responseHeaders) return noFinding()
    const findings: ScanFinding[] = []
    const setCookies = getAllSetCookies(tx)
    if (setCookies.length === 0) return noFinding()

    for (const cookie of setCookies) {
      const name = cookie.split('=')[0]?.trim() || 'unknown'
      const lower = cookie.toLowerCase()
      const issues: string[] = []

      if (!lower.includes('httponly')) issues.push('missing HttpOnly flag (accessible to JavaScript)')
      if (tx.scheme === 'https' && !lower.includes('secure')) issues.push('missing Secure flag on HTTPS connection')
      if (!lower.includes('samesite')) issues.push('missing SameSite attribute')

      if (issues.length > 0) {
        findings.push({
          found: true, severity: 'medium', confidence: 'certain',
          evidence: `Set-Cookie: ${cookie.substring(0, 200)}`,
          description: `Cookie "${name}" has security issues: ${issues.join('; ')}.`,
          remediation: 'Set HttpOnly, Secure (on HTTPS), and SameSite=Lax or Strict on all cookies.',
          affectedUrl: tx.url, parameter: name
        })
      }
    }
    return findings
  }
}

const cookieSameSiteNone: ScannerRule = {
  id: 'passive-cookie-samesite-none',
  name: 'Cookie SameSite=None Without Secure',
  description: 'A cookie uses SameSite=None but lacks the Secure flag.',
  category: 'Cookies',
  cwe: 'CWE-1275',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    const findings: ScanFinding[] = []
    for (const cookie of getAllSetCookies(tx)) {
      const lower = cookie.toLowerCase()
      if (lower.includes('samesite=none') && !lower.includes('secure')) {
        const name = cookie.split('=')[0]?.trim() || 'unknown'
        findings.push({
          found: true, severity: 'medium', confidence: 'certain',
          evidence: `Set-Cookie: ${cookie.substring(0, 200)}`,
          description: `Cookie "${name}" sets SameSite=None without the Secure flag. Modern browsers reject this combination, breaking cross-site functionality.`,
          remediation: 'Always pair SameSite=None with the Secure flag.',
          affectedUrl: tx.url, parameter: name
        })
      }
    }
    return findings
  }
}

const cookieBroadDomain: ScannerRule = {
  id: 'passive-cookie-broad-domain',
  name: 'Cookie with Overly Broad Domain',
  description: 'A cookie is set with a domain attribute that includes parent or sibling subdomains.',
  category: 'Cookies',
  cwe: 'CWE-287',
  severity: 'low',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    const findings: ScanFinding[] = []
    for (const cookie of getAllSetCookies(tx)) {
      const domainMatch = /domain\s*=\s*\.?([^\s;]+)/i.exec(cookie)
      if (!domainMatch) continue
      const cookieDomain = domainMatch[1].toLowerCase()
      const hostParts = tx.host.toLowerCase().split('.')
      const cookieParts = cookieDomain.split('.')
      if (cookieParts.length < hostParts.length) {
        const name = cookie.split('=')[0]?.trim() || 'unknown'
        findings.push({
          found: true, severity: 'low', confidence: 'firm',
          evidence: `Set-Cookie: ${cookie.substring(0, 200)}`,
          description: `Cookie "${name}" is scoped to domain "${cookieDomain}", which is broader than the current host "${tx.host}". Sibling subdomains can read this cookie.`,
          remediation: 'Scope cookies to the most specific domain possible. Avoid setting domain to parent domains unless required.',
          affectedUrl: tx.url, parameter: name
        })
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  INFORMATION DISCLOSURE
// ──────────────────────────────────────────────────────────────

const informationDisclosure: ScannerRule = {
  id: 'passive-info-disclosure',
  name: 'Server Information Disclosure',
  description: 'The server reveals technology information in response headers.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (!tx.responseHeaders) return noFinding()
    const findings: ScanFinding[] = []
    const leakyHeaders = [
      { name: 'server', label: 'Server' },
      { name: 'x-powered-by', label: 'X-Powered-By' },
      { name: 'x-aspnet-version', label: 'X-AspNet-Version' },
      { name: 'x-aspnetmvc-version', label: 'X-AspNetMvc-Version' },
      { name: 'x-generator', label: 'X-Generator' }
    ]

    for (const lh of leakyHeaders) {
      const val = hdr(tx, lh.name)
      if (val && val.length > 0) {
        const hasVersion = /\d+\./.test(val)
        findings.push({
          found: true, severity: hasVersion ? 'low' : 'info', confidence: 'certain',
          evidence: `${lh.label}: ${val}`,
          description: `The "${lh.label}" header discloses server technology${hasVersion ? ' and version' : ''} information, aiding attacker reconnaissance.`,
          remediation: `Remove or genericize the ${lh.label} response header.`,
          affectedUrl: tx.url
        })
      }
    }
    return findings
  }
}

const viaHeaderDisclosure: ScannerRule = {
  id: 'passive-via-header',
  name: 'Via Header Proxy Disclosure',
  description: 'The Via header reveals internal proxy/gateway infrastructure.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'low',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    const val = hdr(tx, 'via')
    if (!val) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'certain',
      evidence: `Via: ${val}`,
      description: 'The Via header reveals internal proxy or gateway information, including software names and versions used in the request chain.',
      remediation: 'Remove or sanitize the Via header in production.',
      affectedUrl: tx.url
    }]
  }
}

const emailAddressDisclosure: ScannerRule = {
  id: 'passive-email-disclosure',
  name: 'Email Address Disclosure',
  description: 'The response body contains email addresses.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'info',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!tx.responseBody) return noFinding()
    const emails = tx.responseBody.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)
    if (!emails || emails.length === 0) return noFinding()
    const unique = [...new Set(emails)].slice(0, 10)
    return [{
      found: true, severity: 'info', confidence: 'firm',
      evidence: `Found ${emails.length} email(s): ${unique.join(', ')}`,
      description: 'Email addresses found in the response may be targeted for phishing, spam, or social engineering attacks.',
      remediation: 'Obfuscate or remove email addresses from public-facing pages where possible.',
      affectedUrl: tx.url
    }]
  }
}

const privateIPDisclosure: ScannerRule = {
  id: 'passive-private-ip',
  name: 'Private IP Address Disclosure',
  description: 'The response contains private/internal IP addresses.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'low',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    const body = tx.responseBody || ''
    const headers = tx.responseHeaders ? JSON.stringify(tx.responseHeaders) : ''
    const combined = body + headers
    const privateIPs = combined.match(/(?:^|[^.\d])(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})(?=[^.\d]|$)/g)
    if (!privateIPs || privateIPs.length === 0) return noFinding()
    const unique = [...new Set(privateIPs.map(ip => ip.trim()))].slice(0, 10)
    return [{
      found: true, severity: 'low', confidence: 'firm',
      evidence: `Private IP(s) found: ${unique.join(', ')}`,
      description: 'Internal/private IP addresses revealed in the response disclose network topology, aiding targeted attacks against internal infrastructure.',
      remediation: 'Remove private IP addresses from responses. Use reverse proxy configurations that strip internal headers.',
      affectedUrl: tx.url
    }]
  }
}

const internalPathDisclosure: ScannerRule = {
  id: 'passive-internal-path',
  name: 'Internal Path Disclosure',
  description: 'The response reveals internal server file paths.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'low',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!tx.responseBody) return noFinding()
    const patterns = [
      /(?:\/home\/\w+\/[^\s<"']{3,})/,
      /(?:\/var\/www\/[^\s<"']{3,})/,
      /(?:\/opt\/[^\s<"']{3,})/,
      /(?:\/srv\/[^\s<"']{3,})/,
      /(?:\/usr\/local\/[^\s<"']{3,})/,
      /(?:C:\\Users\\[^\s<"']{3,})/i,
      /(?:C:\\inetpub\\[^\s<"']{3,})/i,
      /(?:C:\\Windows\\[^\s<"']{3,})/i,
      /(?:D:\\[^\s<"']{3,})/i
    ]
    for (const pattern of patterns) {
      const match = pattern.exec(tx.responseBody)
      if (match) {
        return [{
          found: true, severity: 'low', confidence: 'firm',
          evidence: `Internal path found: ${match[0].substring(0, 200)}`,
          description: 'Server-side file paths disclosed in the response reveal the application\'s directory structure, OS, and potentially usernames.',
          remediation: 'Configure the application to suppress internal paths in error messages and responses.',
          affectedUrl: tx.url
        }]
      }
    }
    return noFinding()
  }
}

const errorDisclosure: ScannerRule = {
  id: 'passive-error-disclosure',
  name: 'Detailed Error Message Disclosure',
  description: 'The response contains a detailed error message or stack trace.',
  category: 'Information Disclosure',
  cwe: 'CWE-209',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!tx.responseBody) return noFinding()
    if (tx.responseStatusCode && tx.responseStatusCode < 400) return noFinding()

    const body = tx.responseBody
    const findings: ScanFinding[] = []

    const stackPatterns = [
      { pattern: /at\s+[\w$.]+\s*\([\w/\\.:]+:\d+:\d+\)/m, label: 'JavaScript/Node.js stack trace' },
      { pattern: /Traceback \(most recent call last\)/m, label: 'Python stack trace' },
      { pattern: /at\s+[\w.]+\.[\w]+\([\w]+\.java:\d+\)/m, label: 'Java stack trace' },
      { pattern: /in\s+[\w\\\/]+\.php on line \d+/m, label: 'PHP error' },
      { pattern: /(?:Fatal|Parse) error:.*in .+\.php/m, label: 'PHP fatal error' },
      { pattern: /Microsoft\.AspNetCore|System\.Web|System\.NullReferenceException/m, label: '.NET stack trace' },
      { pattern: /panic:.*goroutine \d+/m, label: 'Go panic' },
      { pattern: /ActionView::Template::Error/m, label: 'Ruby on Rails error' },
      { pattern: /Exception in thread "main"/m, label: 'Java exception' }
    ]

    for (const sp of stackPatterns) {
      const match = sp.pattern.exec(body)
      if (match) {
        findings.push({
          found: true, severity: 'medium', confidence: 'certain',
          evidence: `${sp.label} detected: ${match[0].substring(0, 200)}`,
          description: `The response contains a ${sp.label}. Stack traces reveal internal paths, library versions, and code structure to attackers.`,
          remediation: 'Configure the application to show generic error pages in production. Log detailed errors server-side only.',
          affectedUrl: tx.url
        })
      }
    }

    const sqlPatterns = [
      { pattern: /(?:SQL syntax|mysql_|ORA-\d{5}|PG::Error|sqlite3\.OperationalError|SQLSTATE\[)/i, label: 'SQL error message' },
      { pattern: /(?:You have an error in your SQL syntax|Unclosed quotation mark|quoted string not properly terminated)/i, label: 'SQL syntax error' }
    ]

    for (const sp of sqlPatterns) {
      const match = sp.pattern.exec(body)
      if (match) {
        findings.push({
          found: true, severity: 'medium', confidence: 'certain',
          evidence: `${sp.label}: ${match[0].substring(0, 200)}`,
          description: 'The response leaks a database error message. This reveals the database type and potentially the query structure, aiding SQL injection attacks.',
          remediation: 'Catch database exceptions and return generic error messages. Never expose raw SQL errors to users.',
          affectedUrl: tx.url
        })
      }
    }

    return findings
  }
}

const sensitiveDataInUrl: ScannerRule = {
  id: 'passive-sensitive-url',
  name: 'Sensitive Data in URL',
  description: 'The request URL contains potentially sensitive parameters.',
  category: 'Information Disclosure',
  cwe: 'CWE-598',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    const findings: ScanFinding[] = []
    const sensitivePatterns = [
      { pattern: /[?&](password|passwd|pwd)=/i, label: 'password' },
      { pattern: /[?&](token|access_token|auth_token|api_token|bearer)=/i, label: 'token' },
      { pattern: /[?&](api_key|apikey|api-key)=/i, label: 'API key' },
      { pattern: /[?&](secret|client_secret)=/i, label: 'secret' },
      { pattern: /[?&](session|sessionid|session_id|sid)=/i, label: 'session identifier' },
      { pattern: /[?&](credit_card|cc_number|card_number)=/i, label: 'credit card' },
      { pattern: /[?&](ssn|social_security)=/i, label: 'SSN' },
      { pattern: /[?&](private_key|privatekey)=/i, label: 'private key' }
    ]

    for (const sp of sensitivePatterns) {
      if (sp.pattern.test(tx.url)) {
        findings.push({
          found: true, severity: 'medium', confidence: 'firm',
          evidence: `URL contains ${sp.label} parameter: ${tx.url.substring(0, 300)}`,
          description: `The request URL contains a "${sp.label}" parameter. URLs are logged in browser history, server logs, proxy logs, and Referer headers, exposing the sensitive value.`,
          remediation: `Send sensitive data (${sp.label}) in the request body using POST instead of in the URL query string.`,
          affectedUrl: tx.url, parameter: sp.label
        })
      }
    }
    return findings
  }
}

const phpSessionInUrl: ScannerRule = {
  id: 'passive-php-session-url',
  name: 'PHP Session ID in URL',
  description: 'The URL contains a PHP session identifier.',
  category: 'Session Management',
  cwe: 'CWE-598',
  severity: 'medium',
  confidence: 'certain',
  type: 'passive',
  async check(tx) {
    if (/[?&]PHPSESSID=/i.test(tx.url)) {
      return [{
        found: true, severity: 'medium', confidence: 'certain',
        evidence: `PHPSESSID found in URL: ${tx.url.substring(0, 300)}`,
        description: 'PHP session ID is transmitted in the URL query string instead of a cookie. This exposes the session ID in browser history, server logs, Referer headers, and proxy logs, enabling session hijacking.',
        remediation: 'Configure PHP to use cookie-only sessions: session.use_only_cookies = 1, session.use_trans_sid = 0.',
        affectedUrl: tx.url
      }]
    }
    return noFinding()
  }
}

const directoryListing: ScannerRule = {
  id: 'passive-directory-listing',
  name: 'Directory Listing Detected',
  description: 'The response appears to be an auto-generated directory listing.',
  category: 'Information Disclosure',
  cwe: 'CWE-548',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    const body = tx.responseBody || ''
    const indicators = [
      '<title>Index of', '<title>Directory listing', 'Directory Listing For',
      '<h1>Index of /', 'Parent Directory</a>', '[To Parent Directory]', 'Last modified</a>'
    ]
    const matches = indicators.filter(i => body.includes(i))
    if (matches.length >= 2) {
      return [{
        found: true, severity: 'medium', confidence: 'firm',
        evidence: `Matched directory listing indicators: ${matches.join(', ')}`,
        description: 'The server is configured to display directory contents, exposing file names, paths, and potentially sensitive files.',
        remediation: 'Disable directory listing in the web server configuration.',
        affectedUrl: tx.url
      }]
    }
    return noFinding()
  }
}

const sensitiveComments: ScannerRule = {
  id: 'passive-sensitive-comments',
  name: 'Sensitive Information in HTML Comments',
  description: 'HTML comments contain potentially sensitive developer notes.',
  category: 'Information Disclosure',
  cwe: 'CWE-615',
  severity: 'info',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx) || !tx.responseBody) return noFinding()
    const comments = tx.responseBody.match(/<!--[\s\S]*?-->/g)
    if (!comments) return noFinding()
    const sensitivePatterns = [
      /TODO/i, /FIXME/i, /HACK/i, /BUG/i, /XXX/i,
      /password/i, /secret/i, /api[_-]?key/i, /token/i,
      /admin/i, /debug/i, /test/i, /temporary/i, /remove/i
    ]
    const found: string[] = []
    for (const comment of comments) {
      if (comment.length < 10 || comment.length > 5000) continue
      for (const pattern of sensitivePatterns) {
        if (pattern.test(comment)) {
          found.push(comment.substring(0, 100))
          break
        }
      }
    }
    if (found.length === 0) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'firm',
      evidence: `Suspicious comments (${found.length}):\n${found.slice(0, 5).join('\n')}`,
      description: 'HTML comments contain developer notes with potentially sensitive keywords (passwords, TODOs, debug info). These may reveal application logic, credentials, or vulnerabilities.',
      remediation: 'Remove all developer comments from production HTML. Use a build step to strip comments.',
      affectedUrl: tx.url
    }]
  }
}

const aspnetViewState: ScannerRule = {
  id: 'passive-viewstate-no-mac',
  name: 'ASP.NET ViewState Without MAC',
  description: 'ASP.NET ViewState is present but may not have MAC protection.',
  category: 'Session Management',
  cwe: 'CWE-642',
  severity: 'high',
  confidence: 'tentative',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx) || !tx.responseBody) return noFinding()
    const match = /name="__VIEWSTATE"[^>]*value="([^"]+)"/i.exec(tx.responseBody)
    if (!match) return noFinding()
    const vs = match[1]
    try {
      const decoded = Buffer.from(vs, 'base64')
      if (decoded.length < 20) {
        return [{
          found: true, severity: 'high', confidence: 'tentative',
          evidence: `ViewState found (${vs.length} chars base64, ${decoded.length} bytes decoded — unusually small, suggesting no MAC)`,
          description: 'ASP.NET ViewState appears to lack Message Authentication Code (MAC) protection. Without MAC, an attacker can tamper with ViewState to manipulate server-side logic or achieve remote code execution.',
          remediation: 'Enable ViewState MAC validation: set enableViewStateMac="true" in web.config and ensure machineKey is configured.',
          affectedUrl: tx.url
        }]
      }
    } catch { /* not base64 */ }
    return noFinding()
  }
}

// ──────────────────────────────────────────────────────────────
//  CORS
// ──────────────────────────────────────────────────────────────

const corsMisconfiguration: ScannerRule = {
  id: 'passive-cors-misconfig',
  name: 'CORS Misconfiguration',
  description: 'The response has a permissive or dangerous CORS configuration.',
  category: 'CORS',
  cwe: 'CWE-942',
  severity: 'high',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!tx.responseHeaders) return noFinding()
    const findings: ScanFinding[] = []

    const acao = hdr(tx, 'access-control-allow-origin')
    const acac = hdr(tx, 'access-control-allow-credentials')

    if (!acao) return noFinding()

    if (acao === '*' && acac?.toLowerCase() === 'true') {
      findings.push({
        found: true, severity: 'high', confidence: 'certain',
        evidence: `Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true`,
        description: 'The server sets ACAO to wildcard with Allow-Credentials. While browsers block this combination, it indicates a misconfigured CORS policy.',
        remediation: 'Never combine Access-Control-Allow-Origin: * with Access-Control-Allow-Credentials: true. Validate the Origin header against an allowlist.',
        affectedUrl: tx.url
      })
    }

    const origin = reqHdr(tx, 'origin')
    if (origin && acao === origin && acac?.toLowerCase() === 'true') {
      findings.push({
        found: true, severity: 'high', confidence: 'firm',
        evidence: `Origin: ${origin}\nAccess-Control-Allow-Origin: ${acao}\nAccess-Control-Allow-Credentials: true`,
        description: 'The server reflects the request Origin in ACAO with credentials allowed. If the server reflects any origin, an attacker can read authenticated responses cross-origin.',
        remediation: 'Validate the Origin header against a strict allowlist. Do not reflect arbitrary origins.',
        affectedUrl: tx.url
      })
    }

    if (acao === 'null' && acac?.toLowerCase() === 'true') {
      findings.push({
        found: true, severity: 'high', confidence: 'firm',
        evidence: `Access-Control-Allow-Origin: null\nAccess-Control-Allow-Credentials: true`,
        description: 'The server allows the "null" origin with credentials. Sandboxed iframes and data: URLs have a null origin, enabling cross-origin data theft.',
        remediation: 'Do not allow "null" as an allowed origin.',
        affectedUrl: tx.url
      })
    }

    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  TRANSPORT SECURITY
// ──────────────────────────────────────────────────────────────

const mixedContent: ScannerRule = {
  id: 'passive-mixed-content',
  name: 'Mixed Content',
  description: 'An HTTPS page loads resources over plain HTTP.',
  category: 'Transport Security',
  cwe: 'CWE-319',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (tx.scheme !== 'https') return noFinding()
    if (!isHtmlResponse(tx) || !tx.responseBody) return noFinding()

    const httpResources = tx.responseBody.match(/(?:src|href|action)\s*=\s*["']http:\/\/[^"']+["']/gi)
    if (!httpResources || httpResources.length === 0) return noFinding()

    return [{
      found: true, severity: 'medium', confidence: 'firm',
      evidence: `Found ${httpResources.length} HTTP resource(s) on HTTPS page:\n${httpResources.slice(0, 5).join('\n')}`,
      description: `This HTTPS page includes ${httpResources.length} resource(s) loaded over plain HTTP. These are vulnerable to man-in-the-middle attacks and may be blocked by modern browsers.`,
      remediation: 'Load all resources over HTTPS. Use protocol-relative or absolute HTTPS URLs.',
      affectedUrl: tx.url
    }]
  }
}

const httpToHttpsRedirectMissing: ScannerRule = {
  id: 'passive-no-https-redirect',
  name: 'HTTP to HTTPS Redirect Missing',
  description: 'An HTTP request did not receive a redirect to HTTPS.',
  category: 'Transport Security',
  cwe: 'CWE-319',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (tx.scheme !== 'http') return noFinding()
    const status = tx.responseStatusCode
    if (!status) return noFinding()
    if (status >= 300 && status < 400) {
      const location = hdr(tx, 'location') || ''
      if (location.startsWith('https://')) return noFinding()
    }
    return [{
      found: true, severity: 'medium', confidence: 'firm',
      evidence: `HTTP request to ${tx.url} returned status ${status} without HTTPS redirect.`,
      description: 'The server does not redirect HTTP traffic to HTTPS. Users accessing the site over plain HTTP are vulnerable to eavesdropping and man-in-the-middle attacks.',
      remediation: 'Configure the server to redirect all HTTP requests to HTTPS with a 301 redirect.',
      affectedUrl: tx.url
    }]
  }
}

const cacheControlSensitive: ScannerRule = {
  id: 'passive-cache-sensitive',
  name: 'Cacheable Sensitive Response',
  description: 'A response that may contain sensitive data is cacheable.',
  category: 'Transport Security',
  cwe: 'CWE-524',
  severity: 'low',
  confidence: 'tentative',
  type: 'passive',
  async check(tx) {
    const urlLower = tx.url.toLowerCase()
    const isSensitive = /(?:login|signin|auth|account|profile|password|admin|dashboard|settings|checkout|payment)/i.test(urlLower)
    if (!isSensitive) return noFinding()
    const cc = hdr(tx, 'cache-control') || ''
    const pragma = hdr(tx, 'pragma') || ''
    if (cc.includes('no-store') || cc.includes('private') || pragma.includes('no-cache')) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'tentative',
      evidence: `Sensitive URL "${tx.path}" with Cache-Control: ${cc || '(absent)'}`,
      description: 'A response from a sensitive endpoint (login, account, etc.) does not set Cache-Control: no-store. Shared caches or the browser cache may store sensitive data.',
      remediation: 'Add Cache-Control: no-store, no-cache, must-revalidate to sensitive responses.',
      affectedUrl: tx.url
    }]
  }
}

// ──────────────────────────────────────────────────────────────
//  HTML / FORM ANALYSIS
// ──────────────────────────────────────────────────────────────

const autocompletePassword: ScannerRule = {
  id: 'passive-autocomplete-password',
  name: 'Password Field Without autocomplete=off',
  description: 'A password input does not disable browser autocomplete.',
  category: 'Session Management',
  cwe: 'CWE-522',
  severity: 'low',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx) || !tx.responseBody) return noFinding()
    const passwordFields = tx.responseBody.match(/<input[^>]*type\s*=\s*["']password["'][^>]*>/gi)
    if (!passwordFields) return noFinding()
    const vulnerable = passwordFields.filter(f => !f.toLowerCase().includes('autocomplete'))
    if (vulnerable.length === 0) return noFinding()
    return [{
      found: true, severity: 'low', confidence: 'firm',
      evidence: `${vulnerable.length} password field(s) without autocomplete attribute:\n${vulnerable[0].substring(0, 200)}`,
      description: 'Password input fields do not have autocomplete="off" or autocomplete="new-password". The browser may store entered passwords, which could be accessed by other users of the same machine.',
      remediation: 'Add autocomplete="off" or autocomplete="new-password" to password fields. Add autocomplete="off" to the parent form.',
      affectedUrl: tx.url
    }]
  }
}

const formExternalAction: ScannerRule = {
  id: 'passive-form-external-action',
  name: 'Form Action to External Domain',
  description: 'An HTML form submits to a different domain than the page.',
  category: 'Session Management',
  cwe: 'CWE-352',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx) || !tx.responseBody) return noFinding()
    const forms = tx.responseBody.match(/<form[^>]*action\s*=\s*["']https?:\/\/([^"'/]+)[^"']*["'][^>]*>/gi)
    if (!forms) return noFinding()
    const findings: ScanFinding[] = []
    for (const form of forms) {
      const actionMatch = /action\s*=\s*["']https?:\/\/([^"'/]+)/i.exec(form)
      if (!actionMatch) continue
      const actionDomain = actionMatch[1].toLowerCase()
      if (actionDomain !== tx.host.toLowerCase() && !actionDomain.endsWith('.' + tx.host.toLowerCase())) {
        findings.push({
          found: true, severity: 'medium', confidence: 'firm',
          evidence: `Form submits to external domain: ${actionDomain}\n${form.substring(0, 200)}`,
          description: `A form on this page submits data to "${actionDomain}", which is a different domain. This could be a data exfiltration vector if the form was injected by an attacker.`,
          remediation: 'Verify that all form actions point to trusted domains. Use CSP form-action directive to restrict form submission targets.',
          affectedUrl: tx.url
        })
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SENSITIVE FILE EXPOSURE
// ──────────────────────────────────────────────────────────────

const sensitiveFileExposure: ScannerRule = {
  id: 'passive-sensitive-file-url',
  name: 'Sensitive File Path in URL',
  description: 'The URL path indicates a potentially sensitive file or directory.',
  category: 'Information Disclosure',
  cwe: 'CWE-538',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    const path = tx.path.toLowerCase()
    const sensitiveFiles = [
      { pattern: /^\/.git\b/, label: 'Git repository' },
      { pattern: /^\/.svn\b/, label: 'SVN metadata' },
      { pattern: /^\/.env\b/, label: 'Environment file' },
      { pattern: /^\/.htaccess\b/, label: 'Apache config' },
      { pattern: /^\/.htpasswd\b/, label: 'Apache password file' },
      { pattern: /^\/wp-config\.php/i, label: 'WordPress config' },
      { pattern: /^\/config\.php/i, label: 'PHP config' },
      { pattern: /^\/web\.config/i, label: 'IIS/ASP.NET config' },
      { pattern: /^\/server-status\b/, label: 'Apache server-status' },
      { pattern: /^\/server-info\b/, label: 'Apache server-info' },
      { pattern: /^\/phpinfo\b/, label: 'PHP info page' },
      { pattern: /^\/elmah\.axd/i, label: 'ELMAH error log' },
      { pattern: /^\/trace\.axd/i, label: 'ASP.NET trace' },
      { pattern: /^\/actuator\b/, label: 'Spring Boot actuator' },
      { pattern: /^\/debug\b/, label: 'Debug endpoint' },
      { pattern: /^\/\.DS_Store/i, label: 'macOS metadata' },
      { pattern: /^\/Thumbs\.db/i, label: 'Windows thumbnail cache' },
      { pattern: /^\/backup/i, label: 'Backup directory' },
      { pattern: /\.bak$/i, label: 'Backup file' },
      { pattern: /\.old$/i, label: 'Old file' },
      { pattern: /\.sql$/i, label: 'SQL dump' },
      { pattern: /\.log$/i, label: 'Log file' },
      { pattern: /^\/composer\.json/i, label: 'Composer manifest' },
      { pattern: /^\/package\.json/i, label: 'npm manifest' },
      { pattern: /^\/Gemfile/i, label: 'Ruby Gemfile' },
    ]

    const status = tx.responseStatusCode
    if (!status || status >= 400) return noFinding()

    for (const sf of sensitiveFiles) {
      if (sf.pattern.test(path)) {
        return [{
          found: true, severity: 'medium', confidence: 'firm',
          evidence: `${sf.label} accessible at ${tx.url} (status ${status})`,
          description: `The ${sf.label} is accessible and returned a ${status} response. This may expose sensitive configuration, credentials, or application internals.`,
          remediation: `Block access to ${sf.label} files/directories in the web server configuration. Return 403 or 404 for sensitive paths.`,
          affectedUrl: tx.url
        }]
      }
    }
    return noFinding()
  }
}

const robotsSensitivePaths: ScannerRule = {
  id: 'passive-robots-sensitive',
  name: 'Sensitive Paths in robots.txt',
  description: 'The robots.txt file reveals potentially sensitive directory paths.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'info',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!tx.path.toLowerCase().endsWith('/robots.txt')) return noFinding()
    if (!tx.responseBody) return noFinding()
    const disallows = tx.responseBody.match(/Disallow:\s*(.+)/gi) || []
    const sensitiveKeywords = ['admin', 'login', 'secret', 'private', 'backup', 'config', 'database', 'db', 'api', 'internal', 'staging', 'dev', 'test']
    const found: string[] = []
    for (const line of disallows) {
      const path = line.replace(/^Disallow:\s*/i, '').trim()
      for (const kw of sensitiveKeywords) {
        if (path.toLowerCase().includes(kw)) {
          found.push(path)
          break
        }
      }
    }
    if (found.length === 0) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'firm',
      evidence: `Sensitive paths in robots.txt:\n${found.slice(0, 10).join('\n')}`,
      description: `The robots.txt file reveals ${found.length} potentially sensitive path(s). While robots.txt is intended for search engine crawlers, it effectively advertises hidden directories to attackers.`,
      remediation: 'Protect sensitive directories with authentication rather than relying on robots.txt. Consider whether listing them provides useful guidance for crawlers.',
      affectedUrl: tx.url
    }]
  }
}

// ──────────────────────────────────────────────────────────────
//  FRAMEABLE RESPONSE (supplementary to XFO)
// ──────────────────────────────────────────────────────────────

const frameableResponse: ScannerRule = {
  id: 'passive-frameable',
  name: 'Frameable Response (Potential Clickjacking)',
  description: 'The page is frameable and contains interactive elements, making it a clickjacking target.',
  category: 'Clickjacking',
  cwe: 'CWE-1021',
  severity: 'medium',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    if (!isHtmlResponse(tx)) return noFinding()
    if (!tx.responseBody) return noFinding()
    const xfo = hdr(tx, 'x-frame-options')
    const csp = hdr(tx, 'content-security-policy')
    if (xfo) return noFinding()
    if (csp && csp.includes('frame-ancestors')) return noFinding()
    const hasInteractive = /<(?:form|button|input|a\s)[^>]*>/i.test(tx.responseBody)
    if (!hasInteractive) return noFinding()
    return [{
      found: true, severity: 'medium', confidence: 'firm',
      evidence: 'Page is frameable (no X-Frame-Options or CSP frame-ancestors) and contains interactive elements (forms, buttons, links).',
      description: 'This page can be embedded in an iframe by any origin and contains interactive elements. An attacker can overlay transparent frames to trick users into clicking hidden actions (clickjacking).',
      remediation: "Add X-Frame-Options: DENY or Content-Security-Policy: frame-ancestors 'none' (or 'self').",
      affectedUrl: tx.url
    }]
  }
}

// ──────────────────────────────────────────────────────────────
//  CORS WITH CREDENTIALS + WILDCARD (additional nuance)
// ──────────────────────────────────────────────────────────────

const corsAllowAllMethods: ScannerRule = {
  id: 'passive-cors-all-methods',
  name: 'CORS Allows All Methods',
  description: 'The CORS preflight response allows dangerous HTTP methods.',
  category: 'CORS',
  cwe: 'CWE-942',
  severity: 'low',
  confidence: 'firm',
  type: 'passive',
  async check(tx) {
    const methods = hdr(tx, 'access-control-allow-methods')
    if (!methods) return noFinding()
    const dangerousMethods = ['PUT', 'DELETE', 'PATCH']
    const allowed = methods.toUpperCase().split(',').map(m => m.trim())
    if (allowed.includes('*')) {
      return [{
        found: true, severity: 'low', confidence: 'firm',
        evidence: `Access-Control-Allow-Methods: ${methods}`,
        description: 'The CORS policy allows all HTTP methods (*), including destructive methods like PUT and DELETE, from cross-origin requests.',
        remediation: 'Restrict allowed methods to only those required (typically GET, POST).',
        affectedUrl: tx.url
      }]
    }
    const dangerousAllowed = dangerousMethods.filter(m => allowed.includes(m))
    if (dangerousAllowed.length > 0) {
      return [{
        found: true, severity: 'info', confidence: 'firm',
        evidence: `Access-Control-Allow-Methods: ${methods}`,
        description: `The CORS policy allows potentially dangerous HTTP methods: ${dangerousAllowed.join(', ')}. Cross-origin requests can use these methods.`,
        remediation: 'Restrict allowed methods to only those required by cross-origin consumers.',
        affectedUrl: tx.url
      }]
    }
    return noFinding()
  }
}

// ──────────────────────────────────────────────────────────────
//  SECURITY MISCELLANEOUS
// ──────────────────────────────────────────────────────────────

const serverVersionInBody: ScannerRule = {
  id: 'passive-server-version-body',
  name: 'Server Version in Response Body',
  description: 'The response body contains server/framework version strings.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'info',
  confidence: 'tentative',
  type: 'passive',
  async check(tx) {
    if (!tx.responseBody) return noFinding()
    if (!isHtmlResponse(tx)) return noFinding()
    const patterns = [
      { pattern: /Apache\/(\d+\.\d+\.\d+)/i, label: 'Apache' },
      { pattern: /nginx\/(\d+\.\d+\.\d+)/i, label: 'nginx' },
      { pattern: /PHP\/(\d+\.\d+\.\d+)/i, label: 'PHP' },
      { pattern: /Microsoft-IIS\/(\d+\.\d+)/i, label: 'IIS' },
      { pattern: /WordPress\s+(\d+\.\d+)/i, label: 'WordPress' },
      { pattern: /jQuery\s+v?(\d+\.\d+\.\d+)/i, label: 'jQuery' },
      { pattern: /Bootstrap\s+v?(\d+\.\d+\.\d+)/i, label: 'Bootstrap' },
      { pattern: /React\s+v?(\d+\.\d+)/i, label: 'React' },
      { pattern: /Angular\s+v?(\d+\.\d+)/i, label: 'Angular' }
    ]
    const found: string[] = []
    for (const p of patterns) {
      const match = p.pattern.exec(tx.responseBody)
      if (match) found.push(`${p.label} ${match[1]}`)
    }
    if (found.length === 0) return noFinding()
    return [{
      found: true, severity: 'info', confidence: 'tentative',
      evidence: `Version strings found: ${found.join(', ')}`,
      description: `The response body reveals technology versions: ${found.join(', ')}. Version information helps attackers identify specific vulnerabilities.`,
      remediation: 'Remove version strings from HTML output. Use meta generators only if necessary.',
      affectedUrl: tx.url
    }]
  }
}

// ──────────────────────────────────────────────────────────────
//  EXPORT
// ──────────────────────────────────────────────────────────────

export const passiveRules: ScannerRule[] = [
  // Security Headers (14)
  missingStrictTransportSecurity,
  hstsMaxAgeTooLow,
  missingXContentTypeOptions,
  missingXFrameOptions,
  missingCSP,
  cspReportOnly,
  missingReferrerPolicy,
  unsafeReferrerPolicy,
  missingPermissionsPolicy,
  missingCOOP,
  missingCORP,
  missingCOEP,
  missingDNSPrefetchControl,
  contentTypeCharsetMissing,
  // Cookies (3)
  cookieSecurity,
  cookieSameSiteNone,
  cookieBroadDomain,
  // Information Disclosure (10)
  informationDisclosure,
  viaHeaderDisclosure,
  emailAddressDisclosure,
  privateIPDisclosure,
  internalPathDisclosure,
  errorDisclosure,
  sensitiveDataInUrl,
  phpSessionInUrl,
  sensitiveComments,
  serverVersionInBody,
  // Session Management (2)
  aspnetViewState,
  autocompletePassword,
  // CORS (2)
  corsMisconfiguration,
  corsAllowAllMethods,
  // Transport Security (3)
  mixedContent,
  httpToHttpsRedirectMissing,
  cacheControlSensitive,
  // Clickjacking (1)
  frameableResponse,
  // Forms (1)
  formExternalAction,
  // File Exposure (2)
  sensitiveFileExposure,
  robotsSensitivePaths,
  // Directory Listing (1)
  directoryListing,
]
