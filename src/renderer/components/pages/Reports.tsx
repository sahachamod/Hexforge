import React, { useState } from 'react'
import { FileText, Download, FileOutput, Clock } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

interface ReportConfig {
  name: string
  template: 'standard' | 'executive' | 'technical' | 'custom'
  format: 'html' | 'json' | 'csv'
  sections: {
    execSummary: boolean
    methodology: boolean
    findings: boolean
    remediation: boolean
    appendix: boolean
  }
  includedSeverities: string[]
}

interface GeneratedReport {
  id: string
  name: string
  format: string
  createdAt: string
  findingsCount: number
  content: string
}

const SEV_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
const SEV_COLORS: Record<string, string> = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#3b82f6', info: '#6b7280' }

function generateHtml(config: ReportConfig, findings: any[], historyCount: number, projectName: string): string {
  const included = findings.filter(f => config.includedSeverities.includes(f.severity))
    .sort((a, b) => (SEV_ORDER[a.severity] ?? 5) - (SEV_ORDER[b.severity] ?? 5))

  const sevCounts: Record<string, number> = {}
  for (const f of included) sevCounts[f.severity] = (sevCounts[f.severity] || 0) + 1

  const esc = (s: string) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${esc(config.name)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;max-width:900px;margin:0 auto;padding:40px 30px;color:#1a1a2e;line-height:1.6;font-size:14px}
h1{font-size:24px;font-weight:700;border-bottom:3px solid #4c6ef5;padding-bottom:12px;margin-bottom:8px}
h2{font-size:18px;font-weight:600;color:#4c6ef5;margin:30px 0 12px;border-left:4px solid #4c6ef5;padding-left:12px}
h3{font-size:15px;font-weight:600;margin:20px 0 8px}
p{margin:6px 0}
.meta{color:#666;font-size:13px;margin-bottom:30px}
.stats{display:flex;gap:16px;margin:16px 0;flex-wrap:wrap}
.stat{background:#f8f9fa;border:1px solid #e9ecef;border-radius:8px;padding:12px 16px;min-width:120px}
.stat-val{font-size:22px;font-weight:700}
.stat-label{font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px}
table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}
th{background:#f1f3f5;padding:8px 12px;border:1px solid #dee2e6;text-align:left;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.3px}
td{padding:8px 12px;border:1px solid #dee2e6;vertical-align:top}
tr:nth-child(even){background:#f8f9fa}
.sev{display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;text-transform:uppercase;color:#fff}
.finding-box{border:1px solid #dee2e6;border-radius:8px;padding:16px;margin:12px 0;page-break-inside:avoid}
.finding-box h3{margin:0 0 8px}
.finding-meta{display:flex;gap:12px;margin-bottom:12px;font-size:12px;color:#666}
.evidence{background:#f1f3f5;padding:10px;border-radius:4px;font-family:monospace;font-size:12px;white-space:pre-wrap;margin:8px 0}
.remediation{background:#e7f5ff;padding:10px;border-radius:4px;margin:8px 0;border-left:3px solid #4c6ef5}
.footer{margin-top:40px;padding-top:16px;border-top:1px solid #dee2e6;font-size:11px;color:#999;text-align:center}
@media print{body{padding:20px}h2{page-break-before:auto}.finding-box{page-break-inside:avoid}}
</style></head><body>
<h1>${esc(config.name)}</h1>
<div class="meta">
<p>Project: ${esc(projectName)} | Generated: ${new Date().toLocaleString()} | Findings: ${included.length} | Requests Analyzed: ${historyCount}</p>
</div>`

  if (config.sections.execSummary) {
    const riskLevel = sevCounts['critical'] ? 'Critical' : sevCounts['high'] ? 'High' : sevCounts['medium'] ? 'Medium' : 'Low'
    html += `<h2>Executive Summary</h2>
<p>This security assessment identified <strong>${included.length} finding${included.length !== 1 ? 's' : ''}</strong> across the target application. The overall risk level is assessed as <strong style="color:${SEV_COLORS[riskLevel.toLowerCase()] || '#666'}">${riskLevel}</strong>.</p>
<div class="stats">`
    for (const sev of ['critical', 'high', 'medium', 'low', 'info']) {
      if (sevCounts[sev]) {
        html += `<div class="stat"><div class="stat-val" style="color:${SEV_COLORS[sev]}">${sevCounts[sev]}</div><div class="stat-label">${sev}</div></div>`
      }
    }
    html += `<div class="stat"><div class="stat-val">${historyCount}</div><div class="stat-label">Requests</div></div></div>`
  }

  if (config.sections.methodology) {
    html += `<h2>Methodology</h2>
<p>Testing was conducted using the <strong>HexForge</strong> penetration testing suite, employing the following techniques:</p>
<ul style="margin:8px 0 8px 24px">
<li>HTTP/HTTPS proxy interception and analysis</li>
<li>Manual endpoint testing via Repeater</li>
<li>Automated vulnerability scanning (passive and active)</li>
<li>Security header analysis</li>
<li>Authentication and session testing</li>
<li>Input validation and injection testing</li>
</ul>
<p>Testing followed OWASP Testing Guide v4.2 methodology and covered the OWASP Top 10 categories.</p>`
  }

  if (config.sections.findings) {
    html += `<h2>Findings Summary</h2>`
    if (included.length === 0) {
      html += `<p>No findings matching the selected severity filters.</p>`
    } else {
      html += `<table><tr><th>#</th><th>Title</th><th>Severity</th><th>Category</th><th>Confidence</th><th>URL</th></tr>`
      included.forEach((f, i) => {
        html += `<tr><td>${i + 1}</td><td>${esc(f.title)}</td><td><span class="sev" style="background:${SEV_COLORS[f.severity] || '#666'}">${f.severity}</span></td><td>${esc(f.category)}</td><td>${esc(f.confidence || 'tentative')}</td><td style="font-size:11px;font-family:monospace;word-break:break-all">${esc(f.affectedUrl || f.url || '')}</td></tr>`
      })
      html += `</table>`

      html += `<h2>Finding Details</h2>`
      included.forEach((f, i) => {
        html += `<div class="finding-box">
<h3>${i + 1}. ${esc(f.title)}</h3>
<div class="finding-meta">
<span><span class="sev" style="background:${SEV_COLORS[f.severity] || '#666'}">${f.severity}</span></span>
<span>Category: ${esc(f.category)}</span>
<span>Confidence: ${esc(f.confidence || 'tentative')}</span>
${f.cwe ? `<span>CWE: ${esc(f.cwe)}</span>` : ''}
</div>
<p><strong>Affected URL:</strong> <code>${esc(f.affectedUrl || f.url || 'N/A')}</code></p>
<p>${esc(f.description)}</p>`
        if (f.evidence) html += `<h4 style="margin:10px 0 4px;font-size:13px">Evidence</h4><div class="evidence">${esc(f.evidence)}</div>`
        if (config.sections.remediation && f.remediation) {
          html += `<div class="remediation"><strong>Remediation:</strong> ${esc(f.remediation)}</div>`
        }
        html += `</div>`
      })
    }
  }

  if (config.sections.remediation && !config.sections.findings) {
    html += `<h2>Remediation Summary</h2><table><tr><th>Finding</th><th>Severity</th><th>Remediation</th></tr>`
    included.filter(f => f.remediation).forEach(f => {
      html += `<tr><td>${esc(f.title)}</td><td><span class="sev" style="background:${SEV_COLORS[f.severity] || '#666'}">${f.severity}</span></td><td>${esc(f.remediation)}</td></tr>`
    })
    html += `</table>`
  }

  if (config.sections.appendix) {
    html += `<h2>Appendix</h2>
<table><tr><th>Item</th><th>Value</th></tr>
<tr><td>Tool</td><td>HexForge Security Testing Suite v0.1.0</td></tr>
<tr><td>Report Date</td><td>${new Date().toISOString()}</td></tr>
<tr><td>Project</td><td>${esc(projectName)}</td></tr>
<tr><td>Total HTTP Requests</td><td>${historyCount}</td></tr>
<tr><td>Total Findings</td><td>${included.length}</td></tr>
</table>`
  }

  html += `<div class="footer">Generated by HexForge Security Testing Suite | ${new Date().toLocaleDateString()}</div></body></html>`
  return html
}

function generateJson(findings: any[], config: ReportConfig, historyCount: number, projectName: string): string {
  const included = findings.filter(f => config.includedSeverities.includes(f.severity))
  return JSON.stringify({
    report: { name: config.name, generatedAt: new Date().toISOString(), project: projectName, totalRequests: historyCount },
    summary: { total: included.length, bySeverity: included.reduce((acc: any, f: any) => { acc[f.severity] = (acc[f.severity] || 0) + 1; return acc }, {}) },
    findings: included
  }, null, 2)
}

function generateCsv(findings: any[], config: ReportConfig): string {
  const included = findings.filter(f => config.includedSeverities.includes(f.severity))
  const headers = ['Title', 'Severity', 'Category', 'Confidence', 'URL', 'Description', 'Evidence', 'Remediation', 'CWE']
  const rows = included.map(f => [f.title, f.severity, f.category, f.confidence, f.affectedUrl || f.url || '', f.description, f.evidence || '', f.remediation || '', f.cwe || '']
    .map(v => `"${String(v).replace(/"/g, '""')}"`)
  )
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
}

function downloadBlob(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function Reports() {
  const { activeProject } = useAppStore()
  const [config, setConfig] = useState<ReportConfig>({
    name: activeProject ? `${activeProject.name} - Security Assessment` : 'Security Assessment Report',
    template: 'standard',
    format: 'html',
    sections: { execSummary: true, methodology: true, findings: true, remediation: true, appendix: true },
    includedSeverities: ['critical', 'high', 'medium', 'low', 'info']
  })
  const [reports, setReports] = useState<GeneratedReport[]>([])
  const [generating, setGenerating] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)

  const templates = [
    { id: 'standard', label: 'Standard', desc: 'Full assessment report with all sections' },
    { id: 'executive', label: 'Executive', desc: 'High-level summary for management' },
    { id: 'technical', label: 'Technical', desc: 'Detailed technical findings and evidence' },
    { id: 'custom', label: 'Custom', desc: 'Choose which sections to include' }
  ]

  const severities = [
    { id: 'critical', label: 'Critical', color: 'bg-red-500' },
    { id: 'high', label: 'High', color: 'bg-orange-500' },
    { id: 'medium', label: 'Medium', color: 'bg-yellow-500' },
    { id: 'low', label: 'Low', color: 'bg-blue-500' },
    { id: 'info', label: 'Info', color: 'bg-gray-500' }
  ]

  const toggleSeverity = (id: string) => {
    setConfig({
      ...config,
      includedSeverities: config.includedSeverities.includes(id)
        ? config.includedSeverities.filter((s) => s !== id)
        : [...config.includedSeverities, id]
    })
  }

  const toggleSection = (key: keyof ReportConfig['sections']) => {
    setConfig({ ...config, sections: { ...config.sections, [key]: !config.sections[key] } })
  }

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const [findingsRes, historyRes] = await Promise.all([
        window.omega.findings.list(),
        window.omega.history.list({ limit: 1 })
      ])

      const findings: any[] = findingsRes.success && findingsRes.data
        ? ((findingsRes.data as any).findings || (Array.isArray(findingsRes.data) ? findingsRes.data : []))
        : []

      const historyCount: number = historyRes.success && historyRes.data
        ? (Array.isArray(historyRes.data) ? historyRes.data.length : 0)
        : 0

      const projectName = activeProject?.name || 'Unknown Project'
      let content: string
      let ext: string
      let mime: string

      switch (config.format) {
        case 'json':
          content = generateJson(findings, config, historyCount, projectName)
          ext = 'json'; mime = 'application/json'; break
        case 'csv':
          content = generateCsv(findings, config)
          ext = 'csv'; mime = 'text/csv'; break
        default:
          content = generateHtml(config, findings, historyCount, projectName)
          ext = 'html'; mime = 'text/html'; break
      }

      setPreview(config.format === 'html' ? content : `<!DOCTYPE html><html><body><pre style="font-family:monospace;font-size:12px;white-space:pre-wrap;padding:20px">${content.replace(/</g, '&lt;')}</pre></body></html>`)

      const included = findings.filter((f: any) => config.includedSeverities.includes(f.severity))
      const newReport: GeneratedReport = {
        id: String(Date.now()),
        name: config.name,
        format: config.format,
        createdAt: new Date().toISOString(),
        findingsCount: included.length,
        content
      }
      setReports([newReport, ...reports])
    } catch (e) {
      console.error('Report generation failed:', e)
    }
    setGenerating(false)
  }

  const handleDownload = (report: GeneratedReport) => {
    const ext = report.format
    const mime = ext === 'json' ? 'application/json' : ext === 'csv' ? 'text/csv' : 'text/html'
    const safeName = report.name.replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '-')
    downloadBlob(report.content, `${safeName}.${ext}`, mime)
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <FileText size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Report Generator</h1>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-96 border-r border-border overflow-y-auto p-4 space-y-5">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">Report Name</label>
            <input type="text" value={config.name} onChange={(e) => setConfig({ ...config, name: e.target.value })}
              className="w-full px-3 py-2 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent" />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2">Template</label>
            <div className="space-y-1">
              {templates.map((t) => (
                <button key={t.id} onClick={() => setConfig({ ...config, template: t.id as ReportConfig['template'] })}
                  className={cn('w-full text-left p-2 rounded-md border transition-colors',
                    config.template === t.id ? 'border-accent bg-accent-muted' : 'border-border bg-surface-2 hover:bg-surface-3')}>
                  <div className="text-xs font-medium text-text-primary">{t.label}</div>
                  <div className="text-2xs text-text-muted">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2">Sections</label>
            <div className="space-y-1">
              {[
                { key: 'execSummary' as const, label: 'Executive Summary' },
                { key: 'methodology' as const, label: 'Methodology' },
                { key: 'findings' as const, label: 'Findings' },
                { key: 'remediation' as const, label: 'Remediation' },
                { key: 'appendix' as const, label: 'Appendix' }
              ].map((s) => (
                <label key={s.key} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-surface-2 cursor-pointer">
                  <input type="checkbox" checked={config.sections[s.key]} onChange={() => toggleSection(s.key)} className="rounded" />
                  <span className="text-xs text-text-secondary">{s.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2">Include Severities</label>
            <div className="flex flex-wrap gap-1">
              {severities.map((s) => (
                <button key={s.id} onClick={() => toggleSeverity(s.id)}
                  className={cn('flex items-center gap-1 px-2 py-1 rounded text-2xs font-medium border transition-colors',
                    config.includedSeverities.includes(s.id) ? 'border-accent bg-accent-muted text-accent' : 'border-border bg-surface-2 text-text-muted')}>
                  <div className={cn('w-2 h-2 rounded-full', s.color)} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-2">Export Format</label>
            <div className="flex gap-2">
              {(['html', 'json', 'csv'] as const).map((f) => (
                <button key={f} onClick={() => setConfig({ ...config, format: f })}
                  className={cn('px-3 py-1.5 rounded-md text-xs font-medium border uppercase transition-colors',
                    config.format === f ? 'border-accent bg-accent-muted text-accent' : 'border-border bg-surface-2 text-text-muted')}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleGenerate} disabled={generating}
            className="w-full flex items-center justify-center gap-1.5 py-2 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
            <FileOutput size={12} /> {generating ? 'Generating...' : 'Generate Report'}
          </button>

          {reports.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-text-secondary mb-2">Generated Reports</h3>
              <div className="space-y-1">
                {reports.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 px-2 py-1.5 bg-surface-2 rounded text-xs group">
                    <FileText size={12} className="text-text-muted flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-text-primary truncate">{r.name}</div>
                      <div className="text-2xs text-text-muted flex gap-2">
                        <span className="uppercase">{r.format}</span>
                        <span>{r.findingsCount} findings</span>
                        <span><Clock size={9} className="inline" /> {new Date(r.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                    <button onClick={() => handleDownload(r)} className="opacity-0 group-hover:opacity-100 p-1 text-accent hover:text-accent-hover transition-opacity">
                      <Download size={12} />
                    </button>
                    <button onClick={() => setPreview(r.format === 'html' ? r.content : `<!DOCTYPE html><html><body><pre style="font-family:monospace;font-size:12px;white-space:pre-wrap;padding:20px">${r.content.replace(/</g, '&lt;')}</pre></body></html>`)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-text-muted hover:text-text-secondary transition-opacity text-2xs">
                      Preview
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto bg-white">
          {preview ? (
            <iframe srcDoc={preview} className="w-full h-full border-none" title="Report Preview" sandbox="" />
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm bg-surface-0">
              Configure and generate a report to preview it here
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
