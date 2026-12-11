import { ipcMain } from 'electron'
import { db } from '../../database'

interface ReportConfig {
  projectId?: string
  template: 'owasp' | 'pci' | 'executive' | 'technical' | 'custom'
  format: 'html' | 'json'
  sections?: string[]
  includeEvidence?: boolean
  includeSeverities?: string[]
}

interface FindingRow {
  id: string
  project_id: string
  title: string
  category: string
  cwe: string | null
  severity: string
  cvss: number | null
  affected_url: string
  method: string | null
  parameter: string | null
  description: string
  technical_impact: string | null
  evidence: string | null
  reproduction_steps: string | null
  remediation: string | null
  confidence: string
  verification_state: string
  created_at: string
  updated_at: string
}

const OWASP_TOP_10 = [
  { id: 'A01', name: 'Broken Access Control', cwes: ['CWE-22', 'CWE-23', 'CWE-35', 'CWE-59', 'CWE-200', 'CWE-201', 'CWE-219', 'CWE-264', 'CWE-275', 'CWE-276', 'CWE-284', 'CWE-285', 'CWE-352', 'CWE-402', 'CWE-425', 'CWE-441', 'CWE-497', 'CWE-538', 'CWE-540', 'CWE-548', 'CWE-552', 'CWE-566', 'CWE-601', 'CWE-639', 'CWE-651', 'CWE-668', 'CWE-706', 'CWE-862', 'CWE-863', 'CWE-913', 'CWE-922', 'CWE-1275'],
    keywords: ['access control', 'idor', 'privilege', 'authorization', 'path traversal', 'directory traversal', 'open redirect', 'csrf', 'forced browsing'] },
  { id: 'A02', name: 'Cryptographic Failures', cwes: ['CWE-261', 'CWE-296', 'CWE-310', 'CWE-319', 'CWE-321', 'CWE-322', 'CWE-323', 'CWE-324', 'CWE-325', 'CWE-326', 'CWE-327', 'CWE-328', 'CWE-329', 'CWE-330', 'CWE-331', 'CWE-335', 'CWE-336', 'CWE-337', 'CWE-338', 'CWE-340', 'CWE-347', 'CWE-523', 'CWE-720', 'CWE-757', 'CWE-759', 'CWE-760', 'CWE-780', 'CWE-818', 'CWE-916'],
    keywords: ['crypto', 'ssl', 'tls', 'certificate', 'encryption', 'hash', 'cleartext', 'plaintext'] },
  { id: 'A03', name: 'Injection', cwes: ['CWE-20', 'CWE-74', 'CWE-75', 'CWE-77', 'CWE-78', 'CWE-79', 'CWE-80', 'CWE-83', 'CWE-87', 'CWE-88', 'CWE-89', 'CWE-90', 'CWE-91', 'CWE-93', 'CWE-94', 'CWE-95', 'CWE-96', 'CWE-97', 'CWE-98', 'CWE-99', 'CWE-100', 'CWE-113', 'CWE-116', 'CWE-138', 'CWE-184', 'CWE-470', 'CWE-471', 'CWE-564', 'CWE-610', 'CWE-643', 'CWE-644', 'CWE-652', 'CWE-917'],
    keywords: ['xss', 'sql injection', 'sqli', 'command injection', 'code injection', 'ldap injection', 'xpath', 'ssti', 'template injection', 'header injection', 'crlf', 'xxe'] },
  { id: 'A04', name: 'Insecure Design', cwes: ['CWE-73', 'CWE-183', 'CWE-209', 'CWE-213', 'CWE-235', 'CWE-256', 'CWE-257', 'CWE-266', 'CWE-269', 'CWE-280', 'CWE-311', 'CWE-312', 'CWE-313', 'CWE-316', 'CWE-419', 'CWE-430', 'CWE-434', 'CWE-444', 'CWE-451', 'CWE-472', 'CWE-501', 'CWE-522', 'CWE-525', 'CWE-539', 'CWE-579', 'CWE-598', 'CWE-602', 'CWE-642', 'CWE-646', 'CWE-650', 'CWE-653', 'CWE-656', 'CWE-657', 'CWE-799', 'CWE-807', 'CWE-840', 'CWE-841', 'CWE-927', 'CWE-1021', 'CWE-1173'],
    keywords: ['design', 'business logic', 'race condition', 'file upload'] },
  { id: 'A05', name: 'Security Misconfiguration', cwes: ['CWE-2', 'CWE-11', 'CWE-13', 'CWE-15', 'CWE-16', 'CWE-260', 'CWE-315', 'CWE-520', 'CWE-526', 'CWE-537', 'CWE-541', 'CWE-547', 'CWE-611', 'CWE-614', 'CWE-756', 'CWE-776', 'CWE-942', 'CWE-1004', 'CWE-1032', 'CWE-1174'],
    keywords: ['misconfiguration', 'default', 'cors', 'headers', 'directory listing', 'debug', 'verbose', 'stack trace', 'error message', 'information disclosure', 'cookie', 'missing header', 'csp', 'hsts', 'x-frame', 'x-content-type'] },
  { id: 'A06', name: 'Vulnerable and Outdated Components', cwes: ['CWE-1035', 'CWE-1104'],
    keywords: ['outdated', 'vulnerable component', 'library', 'framework', 'dependency', 'cve'] },
  { id: 'A07', name: 'Identification and Authentication Failures', cwes: ['CWE-255', 'CWE-259', 'CWE-287', 'CWE-288', 'CWE-290', 'CWE-294', 'CWE-295', 'CWE-297', 'CWE-300', 'CWE-302', 'CWE-304', 'CWE-306', 'CWE-307', 'CWE-346', 'CWE-384', 'CWE-521', 'CWE-613', 'CWE-620', 'CWE-640', 'CWE-798', 'CWE-940', 'CWE-1216'],
    keywords: ['authentication', 'session', 'credential', 'password', 'brute force', 'login', 'token'] },
  { id: 'A08', name: 'Software and Data Integrity Failures', cwes: ['CWE-345', 'CWE-353', 'CWE-426', 'CWE-494', 'CWE-502', 'CWE-565', 'CWE-784', 'CWE-829', 'CWE-830', 'CWE-915'],
    keywords: ['deserialization', 'integrity', 'ci/cd', 'supply chain', 'unsigned'] },
  { id: 'A09', name: 'Security Logging and Monitoring Failures', cwes: ['CWE-117', 'CWE-223', 'CWE-532', 'CWE-778'],
    keywords: ['logging', 'monitoring', 'audit', 'log injection'] },
  { id: 'A10', name: 'Server-Side Request Forgery (SSRF)', cwes: ['CWE-918'],
    keywords: ['ssrf', 'server-side request'] }
]

const PCI_DSS_MAPPING = [
  { req: '6.5.1', name: 'Injection Flaws (SQL, OS, LDAP)', categories: ['SQL Injection', 'Command Injection', 'Injection'], keywords: ['injection', 'sqli', 'command injection'] },
  { req: '6.5.2', name: 'Buffer Overflows', categories: ['Buffer Overflow'], keywords: ['buffer overflow', 'overflow'] },
  { req: '6.5.3', name: 'Insecure Cryptographic Storage', categories: ['Cryptography'], keywords: ['crypto', 'encryption', 'cleartext', 'plaintext'] },
  { req: '6.5.4', name: 'Insecure Communications', categories: ['Transport Security'], keywords: ['ssl', 'tls', 'hsts', 'http', 'cleartext'] },
  { req: '6.5.5', name: 'Improper Error Handling', categories: ['Information Disclosure'], keywords: ['error', 'stack trace', 'verbose', 'debug'] },
  { req: '6.5.7', name: 'Cross-Site Scripting (XSS)', categories: ['XSS', 'Cross-Site Scripting'], keywords: ['xss', 'cross-site scripting', 'script injection'] },
  { req: '6.5.8', name: 'Improper Access Control', categories: ['Access Control', 'Authorization'], keywords: ['access control', 'authorization', 'idor'] },
  { req: '6.5.9', name: 'Cross-Site Request Forgery (CSRF)', categories: ['CSRF'], keywords: ['csrf', 'cross-site request forgery'] },
  { req: '6.5.10', name: 'Broken Authentication', categories: ['Authentication'], keywords: ['authentication', 'session', 'credential', 'login'] }
]

function getFindings(projectId?: string): FindingRow[] {
  if (projectId) {
    return db().prepare('SELECT * FROM findings WHERE project_id = ? ORDER BY CASE severity WHEN \'critical\' THEN 1 WHEN \'high\' THEN 2 WHEN \'medium\' THEN 3 WHEN \'low\' THEN 4 ELSE 5 END, created_at DESC').all(projectId) as FindingRow[]
  }
  const active = db().prepare('SELECT id FROM projects WHERE is_active = 1 LIMIT 1').get() as any
  if (active) {
    return db().prepare('SELECT * FROM findings WHERE project_id = ? ORDER BY CASE severity WHEN \'critical\' THEN 1 WHEN \'high\' THEN 2 WHEN \'medium\' THEN 3 WHEN \'low\' THEN 4 ELSE 5 END, created_at DESC').all(active.id) as FindingRow[]
  }
  return db().prepare('SELECT * FROM findings ORDER BY CASE severity WHEN \'critical\' THEN 1 WHEN \'high\' THEN 2 WHEN \'medium\' THEN 3 WHEN \'low\' THEN 4 ELSE 5 END, created_at DESC').all() as FindingRow[]
}

function getProject(projectId?: string): any {
  if (projectId) return db().prepare('SELECT * FROM projects WHERE id = ?').get(projectId)
  return db().prepare('SELECT * FROM projects WHERE is_active = 1 LIMIT 1').get()
}

function matchFindingToOwaspCategory(finding: FindingRow, category: typeof OWASP_TOP_10[0]): boolean {
  if (finding.cwe && category.cwes.includes(finding.cwe)) return true
  const text = `${finding.title} ${finding.category} ${finding.description}`.toLowerCase()
  return category.keywords.some(kw => text.includes(kw))
}

function matchFindingToPciReq(finding: FindingRow, pci: typeof PCI_DSS_MAPPING[0]): boolean {
  if (pci.categories.some(c => finding.category.toLowerCase().includes(c.toLowerCase()))) return true
  const text = `${finding.title} ${finding.category} ${finding.description}`.toLowerCase()
  return pci.keywords.some(kw => text.includes(kw))
}

function esc(s: string | null | undefined): string {
  if (!s) return ''
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function severityColor(sev: string): string {
  switch (sev) {
    case 'critical': return '#dc2626'
    case 'high': return '#ea580c'
    case 'medium': return '#d97706'
    case 'low': return '#2563eb'
    default: return '#6b7280'
  }
}

function severityScore(sev: string): number {
  switch (sev) {
    case 'critical': return 10
    case 'high': return 7
    case 'medium': return 4
    case 'low': return 1
    default: return 0
  }
}

function buildHTMLHead(title: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;color:#1e293b;line-height:1.6;padding:40px;max-width:1100px;margin:0 auto;background:#fff}
  h1{font-size:28px;border-bottom:3px solid #0f172a;padding-bottom:12px;margin-bottom:24px}
  h2{font-size:22px;color:#0f172a;margin:32px 0 16px;border-bottom:1px solid #e2e8f0;padding-bottom:8px}
  h3{font-size:17px;margin:20px 0 10px}
  .cover{text-align:center;padding:60px 0;border-bottom:3px solid #0f172a;margin-bottom:40px}
  .cover h1{border:none;font-size:36px;margin-bottom:8px}
  .cover .subtitle{font-size:18px;color:#64748b;margin-bottom:24px}
  .cover .meta{font-size:14px;color:#94a3b8}
  .toc{margin:20px 0 40px}
  .toc a{color:#2563eb;text-decoration:none}
  .toc a:hover{text-decoration:underline}
  .toc li{margin:4px 0}
  .severity-badge{display:inline-block;padding:2px 10px;border-radius:12px;color:#fff;font-size:12px;font-weight:600;text-transform:uppercase}
  .severity-critical{background:#dc2626}
  .severity-high{background:#ea580c}
  .severity-medium{background:#d97706}
  .severity-low{background:#2563eb}
  .severity-info{background:#6b7280}
  table{width:100%;border-collapse:collapse;margin:16px 0}
  th,td{padding:8px 12px;text-align:left;border:1px solid #e2e8f0;font-size:14px}
  th{background:#f1f5f9;font-weight:600}
  tr:nth-child(even){background:#f8fafc}
  .chart-bar{height:28px;border-radius:4px;display:inline-block;min-width:2px}
  .chart-row{display:flex;align-items:center;gap:12px;margin:4px 0}
  .chart-label{width:80px;font-size:13px;text-align:right;font-weight:600}
  .chart-count{font-size:13px;color:#64748b}
  .finding-card{border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:16px 0;page-break-inside:avoid}
  .finding-card h3{margin:0 0 8px}
  .finding-meta{font-size:13px;color:#64748b;margin-bottom:12px}
  .finding-section{margin:8px 0}
  .finding-section strong{font-size:13px;color:#475569}
  .evidence{background:#f1f5f9;padding:10px;border-radius:4px;font-family:monospace;font-size:12px;white-space:pre-wrap;overflow-x:auto;max-height:200px}
  .status-found{color:#16a34a;font-weight:600}
  .status-not-found{color:#94a3b8}
  .risk-score{font-size:48px;font-weight:700;text-align:center;margin:16px 0}
  .risk-high{color:#dc2626}
  .risk-medium{color:#d97706}
  .risk-low{color:#16a34a}
  .footer{margin-top:60px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center}
  @media print{body{padding:20px}.cover{padding:40px 0}h2{page-break-before:always}}
</style>
</head>
<body>`
}

function buildCoverPage(project: any, template: string): string {
  const templateNames: Record<string, string> = {
    owasp: 'OWASP Top 10 Assessment',
    pci: 'PCI DSS Compliance Report',
    executive: 'Executive Summary',
    technical: 'Technical Assessment Report',
    custom: 'Security Assessment Report'
  }
  return `<div class="cover">
  <h1>HexForge Security Report</h1>
  <div class="subtitle">${esc(templateNames[template] || template)}</div>
  <div class="meta">
    <p><strong>Project:</strong> ${esc(project?.name || 'All Projects')}</p>
    <p><strong>Generated:</strong> ${new Date().toISOString().split('T')[0]}</p>
    <p><strong>Tool:</strong> HexForge Web Penetration Testing Suite v33.2.0</p>
  </div>
</div>`
}

function buildSeverityChart(findings: FindingRow[]): string {
  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1
  const max = Math.max(...Object.values(counts), 1)

  let html = '<h2 id="severity-breakdown">Severity Breakdown</h2>\n'
  for (const [sev, count] of Object.entries(counts)) {
    const pct = (count / max) * 100
    html += `<div class="chart-row">
  <div class="chart-label">${sev.charAt(0).toUpperCase() + sev.slice(1)}</div>
  <div class="chart-bar" style="width:${Math.max(pct, 1)}%;background:${severityColor(sev)}">&nbsp;</div>
  <div class="chart-count">${count}</div>
</div>\n`
  }
  return html
}

function buildFindingCard(f: FindingRow, includeEvidence: boolean): string {
  let html = `<div class="finding-card">
  <h3>${esc(f.title)} <span class="severity-badge severity-${f.severity}">${f.severity}</span></h3>
  <div class="finding-meta">
    ${f.category ? `Category: ${esc(f.category)}` : ''}
    ${f.cwe ? ` | ${esc(f.cwe)}` : ''}
    ${f.cvss ? ` | CVSS: ${f.cvss}` : ''}
    ${f.affected_url ? ` | URL: ${esc(f.affected_url)}` : ''}
    ${f.method ? ` | Method: ${esc(f.method)}` : ''}
    ${f.parameter ? ` | Param: ${esc(f.parameter)}` : ''}
  </div>`

  if (f.description) html += `<div class="finding-section"><strong>Description:</strong><p>${esc(f.description)}</p></div>`
  if (f.technical_impact) html += `<div class="finding-section"><strong>Technical Impact:</strong><p>${esc(f.technical_impact)}</p></div>`
  if (includeEvidence && f.evidence) html += `<div class="finding-section"><strong>Evidence:</strong><div class="evidence">${esc(f.evidence)}</div></div>`
  if (f.reproduction_steps) html += `<div class="finding-section"><strong>Reproduction Steps:</strong><p>${esc(f.reproduction_steps)}</p></div>`
  if (f.remediation) html += `<div class="finding-section"><strong>Remediation:</strong><p>${esc(f.remediation)}</p></div>`

  html += `<div class="finding-meta">Confidence: ${f.confidence} | State: ${f.verification_state} | Found: ${f.created_at?.split('T')[0] || ''}</div>`
  html += '</div>'
  return html
}

function generateOwaspHTML(findings: FindingRow[], project: any): string {
  let html = buildHTMLHead('OWASP Top 10 Assessment - HexForge')
  html += buildCoverPage(project, 'owasp')
  html += buildSeverityChart(findings)

  html += '<h2 id="owasp-mapping">OWASP Top 10 (2021) Mapping</h2>\n<table><tr><th>Category</th><th>Status</th><th>Findings</th></tr>'

  for (const cat of OWASP_TOP_10) {
    const matched = findings.filter(f => matchFindingToOwaspCategory(f, cat))
    const status = matched.length > 0 ? '<span class="status-found">FOUND</span>' : '<span class="status-not-found">Not Found</span>'
    html += `<tr><td><strong>${cat.id}:</strong> ${esc(cat.name)}</td><td>${status}</td><td>${matched.length}</td></tr>`
  }
  html += '</table>'

  for (const cat of OWASP_TOP_10) {
    const matched = findings.filter(f => matchFindingToOwaspCategory(f, cat))
    if (matched.length === 0) continue
    html += `<h2 id="owasp-${cat.id.toLowerCase()}">${cat.id}: ${esc(cat.name)} (${matched.length} findings)</h2>`
    for (const f of matched) html += buildFindingCard(f, true)
  }

  html += `<div class="footer">Generated by HexForge v33.2.0 | ${new Date().toISOString()}</div></body></html>`
  return html
}

function generatePciHTML(findings: FindingRow[], project: any): string {
  let html = buildHTMLHead('PCI DSS Compliance Report - HexForge')
  html += buildCoverPage(project, 'pci')
  html += buildSeverityChart(findings)

  html += '<h2 id="pci-mapping">PCI DSS v3.2.1 Requirement 6.5 Mapping</h2>\n<table><tr><th>Requirement</th><th>Description</th><th>Status</th><th>Findings</th></tr>'

  for (const pci of PCI_DSS_MAPPING) {
    const matched = findings.filter(f => matchFindingToPciReq(f, pci))
    const status = matched.length > 0 ? '<span class="status-found">FAIL</span>' : '<span class="status-not-found">PASS</span>'
    html += `<tr><td>${pci.req}</td><td>${esc(pci.name)}</td><td>${status}</td><td>${matched.length}</td></tr>`
  }
  html += '</table>'

  for (const pci of PCI_DSS_MAPPING) {
    const matched = findings.filter(f => matchFindingToPciReq(f, pci))
    if (matched.length === 0) continue
    html += `<h2 id="pci-${pci.req}">Req ${pci.req}: ${esc(pci.name)} (${matched.length} findings)</h2>`
    for (const f of matched) html += buildFindingCard(f, true)
  }

  html += `<div class="footer">Generated by HexForge v33.2.0 | ${new Date().toISOString()}</div></body></html>`
  return html
}

function generateExecutiveHTML(findings: FindingRow[], project: any): string {
  let html = buildHTMLHead('Executive Summary - HexForge')
  html += buildCoverPage(project, 'executive')

  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1
  const totalScore = findings.reduce((sum, f) => sum + severityScore(f.severity), 0)
  const maxScore = findings.length * 10 || 1
  const riskPct = Math.round((totalScore / maxScore) * 100)
  const riskClass = riskPct > 60 ? 'risk-high' : riskPct > 30 ? 'risk-medium' : 'risk-low'

  html += `<h2 id="risk-overview">Risk Overview</h2>
<div class="risk-score ${riskClass}">${riskPct}%</div>
<p style="text-align:center;color:#64748b">Overall Risk Score (weighted by severity)</p>`

  html += `<h2 id="summary-stats">Summary Statistics</h2>
<table>
<tr><th>Metric</th><th>Value</th></tr>
<tr><td>Total Findings</td><td>${findings.length}</td></tr>
<tr><td>Critical</td><td style="color:${severityColor('critical')};font-weight:700">${counts.critical}</td></tr>
<tr><td>High</td><td style="color:${severityColor('high')};font-weight:700">${counts.high}</td></tr>
<tr><td>Medium</td><td style="color:${severityColor('medium')};font-weight:700">${counts.medium}</td></tr>
<tr><td>Low</td><td style="color:${severityColor('low')};font-weight:700">${counts.low}</td></tr>
<tr><td>Info</td><td>${counts.info}</td></tr>
</table>`

  html += buildSeverityChart(findings)

  const topCritical = findings.filter(f => f.severity === 'critical' || f.severity === 'high').slice(0, 5)
  if (topCritical.length > 0) {
    html += '<h2 id="top-issues">Top Critical Issues</h2>'
    html += '<table><tr><th>#</th><th>Title</th><th>Severity</th><th>Category</th><th>URL</th></tr>'
    topCritical.forEach((f, i) => {
      html += `<tr><td>${i + 1}</td><td>${esc(f.title)}</td><td><span class="severity-badge severity-${f.severity}">${f.severity}</span></td><td>${esc(f.category)}</td><td>${esc(f.affected_url)}</td></tr>`
    })
    html += '</table>'
  }

  const categories = [...new Set(findings.map(f => f.category))]
  html += '<h2 id="by-category">Findings by Category</h2><table><tr><th>Category</th><th>Count</th><th>Highest Severity</th></tr>'
  for (const cat of categories) {
    const catFindings = findings.filter(f => f.category === cat)
    const highest = catFindings[0]?.severity || 'info'
    html += `<tr><td>${esc(cat)}</td><td>${catFindings.length}</td><td><span class="severity-badge severity-${highest}">${highest}</span></td></tr>`
  }
  html += '</table>'

  html += '<h2 id="remediation-priorities">Remediation Priorities</h2><ol>'
  for (const f of topCritical) {
    html += `<li><strong>${esc(f.title)}</strong>: ${esc(f.remediation || 'Review and remediate this finding')}</li>`
  }
  html += '</ol>'

  html += `<div class="footer">Generated by HexForge v33.2.0 | ${new Date().toISOString()}</div></body></html>`
  return html
}

function generateTechnicalHTML(findings: FindingRow[], project: any): string {
  let html = buildHTMLHead('Technical Assessment Report - HexForge')
  html += buildCoverPage(project, 'technical')

  html += '<h2>Table of Contents</h2><ul class="toc">'
  html += '<li><a href="#severity-breakdown">Severity Breakdown</a></li>'
  const sevGroups = ['critical', 'high', 'medium', 'low', 'info']
  for (const sev of sevGroups) {
    const count = findings.filter(f => f.severity === sev).length
    if (count > 0) html += `<li><a href="#sev-${sev}">${sev.charAt(0).toUpperCase() + sev.slice(1)} Findings (${count})</a></li>`
  }
  html += '</ul>'

  html += buildSeverityChart(findings)

  for (const sev of sevGroups) {
    const group = findings.filter(f => f.severity === sev)
    if (group.length === 0) continue
    html += `<h2 id="sev-${sev}">${sev.charAt(0).toUpperCase() + sev.slice(1)} Findings (${group.length})</h2>`
    for (const f of group) html += buildFindingCard(f, true)
  }

  html += `<div class="footer">Generated by HexForge v33.2.0 | ${new Date().toISOString()}</div></body></html>`
  return html
}

function generateCustomHTML(findings: FindingRow[], project: any, config: ReportConfig): string {
  const sections = config.sections || ['cover', 'severity', 'findings']
  const sevFilter = config.includeSeverities
  const filtered = sevFilter ? findings.filter(f => sevFilter.includes(f.severity)) : findings

  let html = buildHTMLHead('Security Assessment Report - HexForge')

  if (sections.includes('cover')) html += buildCoverPage(project, 'custom')
  if (sections.includes('severity')) html += buildSeverityChart(filtered)

  if (sections.includes('summary')) {
    const counts: Record<string, number> = {}
    for (const f of filtered) counts[f.severity] = (counts[f.severity] || 0) + 1
    html += '<h2>Summary</h2><table><tr><th>Severity</th><th>Count</th></tr>'
    for (const [s, c] of Object.entries(counts)) {
      html += `<tr><td><span class="severity-badge severity-${s}">${s}</span></td><td>${c}</td></tr>`
    }
    html += `<tr><td><strong>Total</strong></td><td><strong>${filtered.length}</strong></td></tr></table>`
  }

  if (sections.includes('owasp')) {
    html += '<h2>OWASP Top 10 Mapping</h2><table><tr><th>Category</th><th>Status</th><th>Findings</th></tr>'
    for (const cat of OWASP_TOP_10) {
      const matched = filtered.filter(f => matchFindingToOwaspCategory(f, cat))
      const status = matched.length > 0 ? '<span class="status-found">FOUND</span>' : '<span class="status-not-found">Not Found</span>'
      html += `<tr><td>${cat.id}: ${esc(cat.name)}</td><td>${status}</td><td>${matched.length}</td></tr>`
    }
    html += '</table>'
  }

  if (sections.includes('pci')) {
    html += '<h2>PCI DSS Mapping</h2><table><tr><th>Requirement</th><th>Status</th><th>Findings</th></tr>'
    for (const pci of PCI_DSS_MAPPING) {
      const matched = filtered.filter(f => matchFindingToPciReq(f, pci))
      const status = matched.length > 0 ? '<span class="status-found">FAIL</span>' : '<span class="status-not-found">PASS</span>'
      html += `<tr><td>${pci.req}: ${esc(pci.name)}</td><td>${status}</td><td>${matched.length}</td></tr>`
    }
    html += '</table>'
  }

  if (sections.includes('findings')) {
    html += '<h2>Detailed Findings</h2>'
    for (const f of filtered) html += buildFindingCard(f, config.includeEvidence !== false)
  }

  html += `<div class="footer">Generated by HexForge v33.2.0 | ${new Date().toISOString()}</div></body></html>`
  return html
}

export function registerReportHandlers(): void {
  ipcMain.handle('report:generate', async (_event, config: ReportConfig) => {
    try {
      if (!config?.template) return { success: false, error: 'Template is required (owasp, pci, executive, technical, custom)' }

      const project = getProject(config.projectId)
      const findings = getFindings(config.projectId)

      if (config.format === 'json') {
        const jsonReport = {
          meta: { template: config.template, project: project?.name || 'All', generatedAt: new Date().toISOString(), tool: 'HexForge v33.2.0', totalFindings: findings.length },
          severityCounts: findings.reduce((acc: Record<string, number>, f) => { acc[f.severity] = (acc[f.severity] || 0) + 1; return acc }, {}),
          findings: findings.map(f => ({
            id: f.id, title: f.title, category: f.category, cwe: f.cwe, severity: f.severity, cvss: f.cvss,
            affectedUrl: f.affected_url, method: f.method, parameter: f.parameter, description: f.description,
            technicalImpact: f.technical_impact, evidence: f.evidence, reproductionSteps: f.reproduction_steps,
            remediation: f.remediation, confidence: f.confidence, verificationState: f.verification_state
          })),
          owaspMapping: config.template === 'owasp' || config.template === 'custom' ? OWASP_TOP_10.map(cat => ({
            id: cat.id, name: cat.name, found: findings.filter(f => matchFindingToOwaspCategory(f, cat)).length
          })) : undefined,
          pciMapping: config.template === 'pci' || config.template === 'custom' ? PCI_DSS_MAPPING.map(pci => ({
            req: pci.req, name: pci.name, found: findings.filter(f => matchFindingToPciReq(f, pci)).length
          })) : undefined
        }
        return { success: true, data: JSON.stringify(jsonReport, null, 2) }
      }

      let html: string
      switch (config.template) {
        case 'owasp': html = generateOwaspHTML(findings, project); break
        case 'pci': html = generatePciHTML(findings, project); break
        case 'executive': html = generateExecutiveHTML(findings, project); break
        case 'technical': html = generateTechnicalHTML(findings, project); break
        case 'custom': html = generateCustomHTML(findings, project, config); break
        default: return { success: false, error: `Unknown template: ${config.template}` }
      }

      return { success: true, data: html }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('report:templates', async () => {
    return {
      success: true,
      data: [
        { id: 'owasp', name: 'OWASP Top 10', description: 'Maps findings to OWASP Top 10 (2021) categories' },
        { id: 'pci', name: 'PCI DSS', description: 'Maps findings to PCI DSS v3.2.1 Requirement 6.5' },
        { id: 'executive', name: 'Executive Summary', description: 'High-level overview with risk score, top issues, and remediation priorities' },
        { id: 'technical', name: 'Technical Detail', description: 'Full finding details grouped by severity with evidence' },
        { id: 'custom', name: 'Custom Report', description: 'Select which sections to include (cover, severity, summary, owasp, pci, findings)' }
      ]
    }
  })
}
