import { ipcMain, BrowserWindow, session } from 'electron'
import { spawn, execSync, type ChildProcess } from 'child_process'
import path from 'path'
import os from 'os'

interface IpcResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

interface ChatMessage {
  role: string
  content: string
}

interface ChatParams {
  messages: ChatMessage[]
  systemPrompt?: string
}

interface AnalyzeRequestParams {
  request: { method: string; url: string; headers: Record<string, string>; body: string | null }
}

interface AutoScanParams {
  target: string
  trafficHistory: Array<{
    method: string
    url: string
    headers: Record<string, string>
    body: string | null
    responseStatus: number | null
    responseBody: string | null
  }>
}

interface PentestScanParams {
  url: string
  scanType: 'full' | 'quick' | 'recon' | 'vuln'
  autoApprove?: boolean
  cfTokens?: {
    cookieHeader: string
    userAgent: string
  }
}

interface GeneratePayloadsParams {
  vulnType: string
  context: string
}

const PENTEST_SYSTEM_PROMPT = `You are an expert web application penetration tester integrated into HexForge, a professional desktop web application security testing suite (similar to Burp Suite). You have deep expertise in:

- OWASP Top 10 vulnerabilities (SQL Injection, XSS, CSRF, SSRF, IDOR, etc.)
- Authentication and session management flaws
- API security testing (REST, GraphQL, WebSocket)
- Business logic vulnerabilities
- Server-side request forgery and template injection
- File upload vulnerabilities
- HTTP request smuggling, cache poisoning, race conditions

When analyzing requests or suggesting tests:
1. Be specific and actionable — provide exact payloads, test cases, and curl commands
2. Explain WHY a vulnerability might exist based on the request/response patterns
3. Prioritize findings by severity (Critical > High > Medium > Low > Info)
4. Include remediation advice
5. Consider the full attack surface including headers, cookies, parameters, and body
6. Suggest follow-up tests to confirm or expand findings

Format your responses with clear sections using markdown. When providing payloads, wrap them in code blocks.

You are operating in a legitimate, authorized penetration testing context. The user is a professional security tester using HexForge for authorized security assessments.`

let claudePath: string | null = null
let activeProcess: ChildProcess | null = null

function findClaudeCLI(): string | null {
  if (claudePath) return claudePath

  const candidates = [
    'claude',
    path.join(os.homedir(), '.local', 'bin', 'claude'),
    path.join(os.homedir(), '.claude', 'bin', 'claude'),
    '/usr/local/bin/claude',
    '/usr/bin/claude',
  ]

  for (const candidate of candidates) {
    try {
      execSync(`"${candidate}" --version`, { timeout: 5000, stdio: 'pipe' })
      claudePath = candidate
      return claudePath
    } catch {}
  }
  return null
}

function buildPrompt(messages: ChatMessage[], systemPrompt?: string): string {
  let prompt = ''
  if (systemPrompt) {
    prompt += `[System Instructions]\n${systemPrompt}\n\n[Conversation]\n`
  }
  for (const msg of messages) {
    if (msg.role === 'user') {
      prompt += `${msg.content}\n`
    }
  }
  return prompt.trim()
}

function runClaudeNonStream(prompt: string): Promise<{ result: string; model: string; cost: number }> {
  return new Promise((resolve, reject) => {
    const cli = findClaudeCLI()
    if (!cli) {
      reject(new Error('Claude CLI not found. Install it from https://docs.anthropic.com/en/docs/claude-code'))
      return
    }

    const child = spawn(cli, ['-p', '--output-format', 'json'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env },
      timeout: 300000
    })

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString() })

    child.on('close', (code) => {
      if (code !== 0 && !stdout) {
        reject(new Error(stderr || `Claude CLI exited with code ${code}`))
        return
      }
      try {
        const parsed = JSON.parse(stdout)
        if (parsed.type === 'result' && parsed.subtype === 'success') {
          const model = Object.keys(parsed.modelUsage || {})[0] || 'unknown'
          const cost = parsed.total_cost_usd || 0
          resolve({ result: parsed.result, model, cost })
        } else {
          reject(new Error(parsed.error || 'Unexpected response format'))
        }
      } catch {
        if (stdout.trim()) {
          resolve({ result: stdout.trim(), model: 'unknown', cost: 0 })
        } else {
          reject(new Error(stderr || 'No response from Claude CLI'))
        }
      }
    })

    child.on('error', (err) => reject(new Error(`Failed to spawn Claude CLI: ${err.message}`)))

    child.stdin?.write(prompt)
    child.stdin?.end()
  })
}

function runClaudeStream(
  prompt: string,
  onToken: (token: string) => void,
  onDone: (fullText: string, model: string) => void,
  onError: (err: Error) => void
): ChildProcess | null {
  const cli = findClaudeCLI()
  if (!cli) {
    onError(new Error('Claude CLI not found. Install it from https://docs.anthropic.com/en/docs/claude-code'))
    return null
  }

  const child = spawn(cli, ['-p', '--output-format', 'stream-json', '--verbose'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env },
    timeout: 300000
  })

  let fullText = ''
  let model = 'unknown'
  let buffer = ''

  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const event = JSON.parse(line)
        if (event.type === 'assistant' && event.message?.content) {
          for (const block of event.message.content) {
            if (block.type === 'text' && block.text) {
              onToken(block.text)
              fullText += block.text
            }
          }
          if (event.message.model) model = event.message.model
        } else if (event.type === 'result') {
          if (event.result && !fullText) {
            fullText = event.result
            onToken(event.result)
          }
          const usedModel = Object.keys(event.modelUsage || {})[0]
          if (usedModel) model = usedModel
        }
      } catch {}
    }
  })

  child.stderr?.on('data', () => {})

  child.on('close', () => {
    if (buffer.trim()) {
      try {
        const event = JSON.parse(buffer)
        if (event.type === 'result' && event.result && !fullText) {
          fullText = event.result
          onToken(event.result)
        }
      } catch {}
    }
    onDone(fullText, model)
  })

  child.on('error', (err) => onError(err))

  child.stdin?.write(prompt)
  child.stdin?.end()

  return child
}

function runClaudeWithTools(
  prompt: string,
  onToken: (token: string) => void,
  onDone: (fullText: string, model: string) => void,
  onError: (err: Error) => void,
  autoApprove: boolean = true
): ChildProcess | null {
  const cli = findClaudeCLI()
  if (!cli) {
    onError(new Error('Claude CLI not found'))
    return null
  }

  const args = ['-p', '--output-format', 'stream-json', '--verbose']

  if (autoApprove) {
    args.push('--dangerously-skip-permissions')
  } else {
    args.push(
      '--allowedTools',
      'mcp__kali-tools__fingerprint_url,mcp__kali-tools__fingerprint_headers,mcp__kali-tools__fingerprint_waf,mcp__kali-tools__tools_nmap,mcp__kali-tools__tools_gobuster,mcp__kali-tools__tools_nikto,mcp__kali-tools__tools_sqlmap,mcp__kali-tools__tools_sslscan,mcp__kali-tools__tools_httpx,mcp__kali-tools__tools_katana,mcp__kali-tools__tools_subfinder,mcp__kali-tools__tools_wpscan,mcp__kali-tools__tools_arjun,mcp__kali-tools__tools_masscan,mcp__kali-tools__cve_search,mcp__kali-tools__cve_package_audit,mcp__kali-tools__exploit_search,mcp__kali-tools__exploit_suggest_for_service,mcp__kali-tools__exploit_suggest_from_nmap,mcp__kali-tools__callback_generate,mcp__kali-tools__callback_start,mcp__kali-tools__callback_check,mcp__kali-tools__callback_status,mcp__kali-tools__parse_tool_output,WebFetch,Bash(read_only:true)'
    )
  }

  const child = spawn(cli, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env },
    timeout: 600000
  })

  let fullText = ''
  let model = 'unknown'
  let buffer = ''

  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const event = JSON.parse(line)
        if (event.type === 'assistant' && event.message?.content) {
          for (const block of event.message.content) {
            if (block.type === 'text' && block.text) {
              onToken(block.text)
              fullText += block.text
            }
            if (block.type === 'tool_use') {
              const toolMsg = `\n\n🔧 **Running:** \`${block.name}\`\n`
              onToken(toolMsg)
              fullText += toolMsg
            }
          }
          if (event.message.model) model = event.message.model
        } else if (event.type === 'tool' && event.message?.content) {
          for (const block of event.message.content) {
            if (block.type === 'text' && block.text) {
              const resultText = block.text.length > 2000
                ? block.text.slice(0, 2000) + '\n... (truncated)'
                : block.text
              const toolResult = `\n\`\`\`\n${resultText}\n\`\`\`\n`
              onToken(toolResult)
              fullText += toolResult
            }
          }
        } else if (event.type === 'result') {
          if (event.result && !fullText) {
            fullText = event.result
            onToken(event.result)
          }
          const usedModel = Object.keys(event.modelUsage || {})[0]
          if (usedModel) model = usedModel
        }
      } catch {}
    }
  })

  child.stderr?.on('data', () => {})

  child.on('close', () => {
    if (buffer.trim()) {
      try {
        const event = JSON.parse(buffer)
        if (event.type === 'result' && event.result && !fullText) {
          fullText = event.result
          onToken(event.result)
        }
      } catch {}
    }
    onDone(fullText, model)
  })

  child.on('error', (err) => onError(err))

  child.stdin?.write(prompt)
  child.stdin?.end()

  return child
}

export function registerAIHandlers(getWindow?: () => BrowserWindow | null): void {
  // ai:status — check if Claude CLI is available
  ipcMain.handle('ai:status', async (): Promise<IpcResponse> => {
    const cli = findClaudeCLI()
    if (!cli) {
      return { success: true, data: { available: false, path: null, version: null } }
    }
    try {
      const version = execSync(`"${cli}" --version`, { timeout: 5000, stdio: 'pipe' }).toString().trim()
      return { success: true, data: { available: true, path: cli, version } }
    } catch {
      return { success: true, data: { available: false, path: cli, version: null } }
    }
  })

  // ai:chat — non-streaming chat via Claude CLI
  ipcMain.handle('ai:chat', async (_event, params: ChatParams): Promise<IpcResponse> => {
    try {
      if (!params.messages?.length) return { success: false, error: 'Messages are required' }
      const prompt = buildPrompt(params.messages, params.systemPrompt || PENTEST_SYSTEM_PROMPT)
      const { result, model, cost } = await runClaudeNonStream(prompt)
      return { success: true, data: { content: result, model, cost } }
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:chat-stream — streaming chat via Claude CLI
  ipcMain.handle('ai:chat-stream', async (_event, params: ChatParams): Promise<IpcResponse> => {
    try {
      if (!params.messages?.length) return { success: false, error: 'Messages are required' }
      const prompt = buildPrompt(params.messages, params.systemPrompt || PENTEST_SYSTEM_PROMPT)
      const win = getWindow?.()

      return new Promise<IpcResponse>((resolve) => {
        const child = runClaudeStream(
          prompt,
          (token) => {
            win?.webContents.send('event:ai-stream', { token, done: false })
          },
          (fullText, model) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, fullText, model })
            activeProcess = null
            resolve({ success: true, data: { content: fullText, model } })
          },
          (err) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, error: err.message })
            activeProcess = null
            resolve({ success: false, error: err.message })
          }
        )
        if (child) activeProcess = child
      })
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:analyze-request — analyze a captured HTTP request
  ipcMain.handle('ai:analyze-request', async (_event, params: AnalyzeRequestParams): Promise<IpcResponse> => {
    try {
      const { method, url, headers, body } = params.request
      const headersStr = Object.entries(headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n')
      const prompt = `[System Instructions]
${PENTEST_SYSTEM_PROMPT}

Analyze this captured HTTP request for security vulnerabilities. Identify all attack vectors, provide specific test payloads, and rate severity.

[HTTP Request]
${method} ${url} HTTP/1.1
${headersStr}
${body ? `\n${body}` : ''}

Provide a comprehensive security analysis with:
1. Attack Surface — all injectable points
2. Potential Vulnerabilities — with severity and confidence
3. Test Payloads — specific payloads for each finding
4. Risk Assessment — overall risk
5. Recommended Next Steps`

      const { result, model } = await runClaudeNonStream(prompt)
      return { success: true, data: { content: result, model } }
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:auto-scan — analyze traffic history
  ipcMain.handle('ai:auto-scan', async (_event, params: AutoScanParams): Promise<IpcResponse> => {
    try {
      const trafficSummary = params.trafficHistory.map((t, i) => {
        const hdrs = Object.entries(t.headers || {}).map(([k, v]) => `  ${k}: ${v}`).join('\n')
        return `--- Request ${i + 1} ---
${t.method} ${t.url}
${hdrs}
${t.body ? `Body: ${t.body.slice(0, 500)}` : ''}
Response: ${t.responseStatus || 'N/A'}
${t.responseBody ? `Response Body: ${t.responseBody.slice(0, 300)}` : ''}`
      }).join('\n\n')

      const prompt = `[System Instructions]
${PENTEST_SYSTEM_PROMPT}

Perform an automated security analysis of this target: ${params.target}

Analyze the following captured HTTP traffic and provide:
1. Complete attack surface mapping
2. Identified vulnerabilities with severity ratings
3. Specific test payloads for each finding
4. Prioritized test plan
5. Quick wins — immediately exploitable issues

[Captured Traffic]
${trafficSummary}

Structure your findings clearly with severity ratings and actionable payloads.`

      const win = getWindow?.()
      return new Promise<IpcResponse>((resolve) => {
        const child = runClaudeStream(
          prompt,
          (token) => {
            win?.webContents.send('event:ai-stream', { token, done: false })
          },
          (fullText, model) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, fullText, model })
            activeProcess = null
            resolve({ success: true, data: { content: fullText, model } })
          },
          (err) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, error: err.message })
            activeProcess = null
            resolve({ success: false, error: err.message })
          }
        )
        if (child) activeProcess = child
      })
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:generate-payloads — generate attack payloads
  ipcMain.handle('ai:generate-payloads', async (_event, params: GeneratePayloadsParams): Promise<IpcResponse> => {
    try {
      const prompt = `[System Instructions]
${PENTEST_SYSTEM_PROMPT}

Generate comprehensive attack payloads for: ${params.vulnType}

Context: ${params.context || 'General web application testing'}

Provide:
1. Basic payloads for initial testing
2. Advanced payloads with WAF bypass techniques
3. Encoded/obfuscated variants
4. Context-specific payloads based on the target
5. For each payload: explain what it tests and expected response if vulnerable

Format payloads in code blocks, organized by technique.`

      const { result, model } = await runClaudeNonStream(prompt)
      return { success: true, data: { content: result, model } }
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:pentest-scan — automated pentest using kali-tools MCP
  ipcMain.handle('ai:pentest-scan', async (_event, params: PentestScanParams): Promise<IpcResponse> => {
    try {
      const { url, scanType } = params
      if (!url) return { success: false, error: 'Target URL is required' }

      const scanPrompts: Record<string, string> = {
        full: `TARGET: ${url}

You are a professional penetration tester. Perform a FULL web application and API security assessment. Do NOT just run recon tools. Actually TEST for real vulnerabilities. Do NOT ask for permission. EXECUTE everything NOW.

You have access to kali-tools MCP and Bash. Use them all.

PHASE 1 — Discovery (run in parallel):
- Use fingerprint_url on ${url} to identify technologies, frameworks, languages
- Use fingerprint_headers on ${url} to analyze security headers
- Use tools_katana on ${url} to crawl and discover all pages, forms, API endpoints, JS files, and parameters
- Use tools_arjun on ${url} to discover hidden GET/POST parameters

PHASE 2 — Web Application Testing (based on discovered endpoints):
For every form, input field, URL parameter, and API endpoint found:

a) **SQL Injection Testing:**
   - Use tools_sqlmap on each endpoint with parameters: test GET params, POST params, cookies, headers
   - Use tools_sqlmap with args "-u <url_with_params> --batch --level=3 --risk=2 --forms"

b) **XSS Testing:**
   - Use Bash to send curl requests with XSS payloads to each parameter found
   - Test reflected XSS: inject <script>alert(1)</script> and encoded variants into every parameter
   - Test stored XSS on any form submissions
   - Check response for reflected/unescaped input

c) **SSRF Testing:**
   - For any URL/redirect/callback/webhook parameters, test with internal IPs (127.0.0.1, 169.254.169.254)
   - Use callback_generate to create a callback URL, inject it into parameters, then callback_check

d) **Path Traversal / LFI:**
   - Use Bash curl to test ../../etc/passwd and variants on file parameters and path segments

e) **Command Injection:**
   - Test parameters with ; id, | id, \`id\`, $(id) payloads via curl

f) **Authentication & Authorization:**
   - Check for default credentials on login pages and admin panels
   - Test for IDOR by manipulating ID parameters
   - Check JWT tokens for weak signing (tools_arjun, manual curl tests)
   - Test session management (cookie flags, session fixation)

g) **API Security:**
   - Discover API docs: curl ${url}/swagger.json, ${url}/api-docs, ${url}/openapi.json, ${url}/graphql
   - Test GraphQL introspection if endpoint found
   - Test API rate limiting
   - Test for mass assignment / parameter pollution
   - Check CORS configuration with curl -H "Origin: https://evil.com"

h) **Information Disclosure:**
   - Check for exposed .git, .env, .DS_Store, backup files, debug endpoints
   - Check error handling — trigger 404/500 errors to see stack traces
   - Check robots.txt, sitemap.xml, security.txt

PHASE 3 — Report all findings in this format:

# Web Application Penetration Test Report — ${url}

## Executive Summary
(Overall risk rating, total vulnerabilities by severity, key findings)

## Target Information
| Field | Value |
|-------|-------|
| URL | ${url} |
| Technologies | ... |
| Endpoints Found | ... |
| Parameters Tested | ... |

## Critical & High Vulnerabilities
For EACH finding:
### [CRITICAL/HIGH] Vulnerability Name
- **Type:** (SQLi/XSS/SSRF/IDOR/CMDi/LFI/etc.)
- **Endpoint:** (exact URL with parameter)
- **Payload:**
\`\`\`
(exact curl command or request that proves it)
\`\`\`
- **Response Evidence:** (what the server returned proving vulnerability)
- **Impact:** (data breach / RCE / account takeover / etc.)
- **Remediation:** (specific fix)

## Medium & Low Vulnerabilities
(Same format, briefer)

## API Security Findings
(API-specific issues: broken auth, excessive data exposure, lack of rate limiting, etc.)

## Security Headers & Configuration
(Missing headers, weak TLS, CORS issues, cookie flags)

## Information Disclosure
(Exposed files, stack traces, version info, debug endpoints)

## Attack Chains
(How multiple findings combine for maximum impact)

## Prioritized Remediation Plan
1. (Most critical fix first)
2. ...

TEST EVERY endpoint and parameter you find. Use sqlmap, curl, callbacks. Produce REAL findings with proof. Do NOT just list theoretical vulnerabilities.`,

        quick: `TARGET: ${url}

You are a penetration tester. Do a QUICK but REAL web application security test. Actually test for vulns, don't just fingerprint. Execute everything NOW.

STEP 1 — Discovery (parallel):
- fingerprint_url on ${url}
- fingerprint_headers on ${url}
- Use Bash: curl -sI ${url} to see response headers
- Use Bash: curl -s ${url}/robots.txt, ${url}/.env, ${url}/api-docs, ${url}/.git/HEAD

STEP 2 — Quick vulnerability tests:
- Use Bash: curl requests to test XSS on any visible parameters (append ?q=<script>alert(1)</script>)
- Use Bash: test for open redirect on any redirect parameters
- Use Bash: curl -H "Origin: https://evil.com" ${url} to check CORS
- Use Bash: check for clickjacking (X-Frame-Options header)
- Use Bash: test common API endpoints (/api/, /graphql, /v1/, /swagger)

STEP 3 — Report:

# Quick Web App Security Test — ${url}

## Technology Stack
## Vulnerabilities Found
(Each with severity, endpoint, evidence, payload)
## Security Misconfigurations
(Headers, CORS, cookies, exposed files)
## Risk Rating: [Critical/High/Medium/Low]
## Top 5 Fixes

Real test results only. Use curl to actually test.`,

        recon: `TARGET: ${url}

You are a penetration tester. Map the FULL attack surface of this web application. Execute all tools NOW.

STEP 1 — Run all discovery tools:
- fingerprint_url on ${url} — technologies
- fingerprint_headers on ${url} — headers
- fingerprint_waf on ${url} — WAF detection
- tools_katana on ${url} — crawl ALL pages, endpoints, forms, JS files
- tools_arjun on ${url} — discover hidden parameters
- Use Bash: curl ${url}/robots.txt, /sitemap.xml, /api-docs, /swagger.json, /graphql, /.well-known/security.txt

STEP 2 — Enumerate further:
- Use Bash: extract all URLs and endpoints from katana output
- Use Bash: check each discovered path for interesting responses
- Identify all forms, input fields, file uploads, API endpoints
- Find all parameters (GET, POST, header-based, cookie-based)
- Identify authentication mechanisms (login pages, JWT, OAuth, session cookies)

STEP 3 — Compile attack surface map:

# Attack Surface Report — ${url}

## Technology Stack
## All Discovered Endpoints
(Table: URL, method, parameters, auth required, notes)
## Forms & Input Points
(Every form with its fields and submission endpoint)
## API Endpoints
(REST/GraphQL endpoints with methods and params)
## Authentication Mechanisms
## File Upload Points
## Interesting Files & Paths
(Exposed configs, backups, debug endpoints, admin panels)
## Hidden Parameters Found
## Recommended Attack Vectors
(What to test based on the attack surface)

Discover everything. Report real findings.`,

        vuln: `TARGET: ${url}

You are a penetration tester. Test this web application for REAL vulnerabilities. Actually exploit them. Execute NOW.

STEP 1 — Discover attack surface:
- tools_katana on ${url} to find all endpoints and parameters
- tools_arjun on ${url} to find hidden parameters
- fingerprint_url on ${url}

STEP 2 — Test for every OWASP Top 10 vulnerability:

a) **Injection (SQLi, NoSQLi, CMDi, LDAPi):**
   - Run tools_sqlmap on EVERY endpoint with parameters: --batch --level=3 --risk=2 --forms
   - Use Bash curl to test command injection payloads on each parameter

b) **Broken Authentication:**
   - Test default creds on login/admin pages
   - Check for user enumeration (different responses for valid/invalid users)
   - Test password reset flows

c) **Sensitive Data Exposure:**
   - curl ${url}/.env, /.git/HEAD, /wp-config.php.bak, /config.php, /debug, /trace
   - Check for sensitive data in responses (API keys, passwords, tokens)

d) **XXE:**
   - If any XML input found, test with XXE payloads via curl

e) **Broken Access Control:**
   - Test IDOR on numeric/uuid parameters
   - Try accessing admin endpoints without auth
   - Test HTTP verb tampering (GET vs POST vs PUT vs DELETE)

f) **Security Misconfiguration:**
   - CORS: curl -H "Origin: https://evil.com"
   - Missing security headers
   - Directory listing
   - Stack traces on errors

g) **XSS:**
   - Test reflected XSS on every parameter with curl
   - Test DOM XSS by checking JS sources from katana

h) **SSRF:**
   - Test URL/redirect params with internal IPs and callback URLs
   - Use callback_generate + callback_check to verify

STEP 3 — For each confirmed vulnerability, provide:

# Vulnerability Assessment — ${url}

## Confirmed Vulnerabilities

### [SEVERITY] Vuln Name
- **OWASP Category:** A01/A02/A03/etc.
- **Endpoint:** exact URL
- **Payload:**
\`\`\`
curl command that exploits it
\`\`\`
- **Server Response:** (proof it worked)
- **Impact:** (what attacker can do)
- **Fix:** (remediation)

## Risk Summary
| Severity | Count |
|----------|-------|
| Critical | ... |
| High | ... |
| Medium | ... |
| Low | ... |

## Exploitation Chains
(Combined attack paths)

## Remediation Priority
(Ordered list)

USE sqlmap, curl, callbacks to ACTUALLY TEST. Report only confirmed real vulnerabilities with evidence.`
      }

      let prompt = scanPrompts[scanType] || scanPrompts.full

      if (params.cfTokens?.cookieHeader) {
        const cfInstructions = `
CLOUDFLARE BYPASS — The target is behind Cloudflare. Use these tokens with EVERY curl and HTTP request:
Cookie: ${params.cfTokens.cookieHeader}
User-Agent: ${params.cfTokens.userAgent}

For EVERY curl command, add: -H "Cookie: ${params.cfTokens.cookieHeader}" -H "User-Agent: ${params.cfTokens.userAgent}"
For tools_sqlmap, add: --cookie="${params.cfTokens.cookieHeader}" --user-agent="${params.cfTokens.userAgent}"
For other kali-tools that accept headers, pass these cookies and user-agent.
Without these tokens, Cloudflare will block your requests.

`
        prompt = cfInstructions + prompt
      }

      const win = getWindow?.()
      const autoApprove = params.autoApprove !== false

      return new Promise<IpcResponse>((resolve) => {
        const child = runClaudeWithTools(
          prompt,
          (token) => {
            win?.webContents.send('event:ai-stream', { token, done: false })
          },
          (fullText, model) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, fullText, model })
            activeProcess = null
            resolve({ success: true, data: { content: fullText, model } })
          },
          (err) => {
            win?.webContents.send('event:ai-stream', { token: '', done: true, error: err.message })
            activeProcess = null
            resolve({ success: false, error: err.message })
          },
          autoApprove
        )
        if (child) activeProcess = child
      })
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:cf-connect — open browser window to solve Cloudflare challenge
  let cfWindow: BrowserWindow | null = null
  ipcMain.handle('ai:cf-connect', async (_event, targetUrl: string): Promise<IpcResponse> => {
    try {
      if (cfWindow && !cfWindow.isDestroyed()) {
        cfWindow.loadURL(targetUrl)
        cfWindow.focus()
        return { success: true, data: { message: 'Window reloaded' } }
      }

      cfWindow = new BrowserWindow({
        width: 1024,
        height: 700,
        title: 'HexForge — Cloudflare Connect',
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        }
      })

      cfWindow.loadURL(targetUrl)

      cfWindow.on('closed', () => { cfWindow = null })

      return { success: true, data: { message: 'Browser opened — solve the Cloudflare challenge, then click Extract Tokens' } }
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:cf-extract — extract cookies from the browser session
  ipcMain.handle('ai:cf-extract', async (_event, targetUrl: string): Promise<IpcResponse> => {
    try {
      const url = new URL(targetUrl)
      const domain = url.hostname

      const ses = cfWindow && !cfWindow.isDestroyed()
        ? cfWindow.webContents.session
        : session.defaultSession

      const cookies = await ses.cookies.get({ domain })

      const cfCookies: Record<string, string> = {}
      let userAgent = ''

      for (const cookie of cookies) {
        cfCookies[cookie.name] = cookie.value
      }

      if (cfWindow && !cfWindow.isDestroyed()) {
        userAgent = await cfWindow.webContents.executeJavaScript('navigator.userAgent')
      }

      const hasCfClearance = cookies.some(c => c.name === 'cf_clearance')
      const hasCfBm = cookies.some(c => c.name === '__cf_bm')

      const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ')

      return {
        success: true,
        data: {
          cookies: cfCookies,
          cookieHeader,
          userAgent,
          domain,
          hasCfClearance,
          hasCfBm,
          totalCookies: cookies.length,
        }
      }
    } catch (e) {
      return { success: false, error: (e as Error).message }
    }
  })

  // ai:cf-close — close the CF browser window
  ipcMain.handle('ai:cf-close', async (): Promise<IpcResponse> => {
    if (cfWindow && !cfWindow.isDestroyed()) {
      cfWindow.close()
      cfWindow = null
    }
    return { success: true }
  })

  // ai:stop — kill active process
  ipcMain.handle('ai:stop', async (): Promise<IpcResponse> => {
    if (activeProcess) {
      activeProcess.kill('SIGTERM')
      activeProcess = null
      return { success: true }
    }
    return { success: true, data: { message: 'No active process' } }
  })
}
