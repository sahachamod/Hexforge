import { ipcMain } from 'electron'
import { randomUUID } from 'crypto'
import { IpcChannels } from '../../../shared/types/ipc'
import type { IpcResponse } from '../../../shared/types/ipc'
import { db } from '../../database'

function mapFinding(row: any) {
  if (!row) return null
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    category: row.category,
    cwe: row.cwe,
    severity: row.severity,
    cvss: row.cvss,
    affectedUrl: row.affected_url,
    method: row.method,
    parameter: row.parameter,
    description: row.description,
    technicalImpact: row.technical_impact,
    evidence: row.evidence,
    reproductionSteps: row.reproduction_steps,
    remediation: row.remediation,
    confidence: row.confidence,
    verificationState: row.verification_state,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function registerFindingHandlers(): void {
  ipcMain.handle(IpcChannels.FINDING_CREATE, async (_event, finding: any): Promise<IpcResponse> => {
    try {
      const now = new Date().toISOString()
      const id = finding.id || randomUUID()

      let projectId = finding.projectId || finding.project_id
      if (!projectId) {
        const active = db().prepare('SELECT id FROM projects WHERE is_active = 1 LIMIT 1').get() as any
        projectId = active?.id
      }
      if (!projectId) {
        return { success: false, error: 'No active project. Create or switch to a project first.' }
      }

      db().prepare(`
        INSERT INTO findings (id, project_id, title, category, cwe, severity, cvss, affected_url,
          method, parameter, description, technical_impact, evidence, reproduction_steps,
          remediation, confidence, verification_state, transaction_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        projectId,
        finding.title,
        finding.category || 'General',
        finding.cwe || null,
        finding.severity || 'info',
        finding.cvss || null,
        finding.affectedUrl || finding.url || '',
        finding.method || null,
        finding.parameter || null,
        finding.description || '',
        finding.technicalImpact || null,
        finding.evidence || null,
        finding.reproductionSteps || null,
        finding.remediation || null,
        finding.confidence || 'tentative',
        finding.verificationState || 'potential',
        finding.transactionId || null,
        now,
        now
      )

      const row = db().prepare('SELECT * FROM findings WHERE id = ?').get(id)
      return { success: true, data: mapFinding(row) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.FINDING_LIST, async (_event, params: any): Promise<IpcResponse> => {
    try {
      const { projectId, severity, verificationState, category, limit = 200, offset = 0 } = params || {}

      let query = 'SELECT * FROM findings WHERE 1=1'
      const queryParams: any[] = []

      if (projectId) {
        query += ' AND project_id = ?'
        queryParams.push(projectId)
      }
      if (severity) {
        query += ' AND severity = ?'
        queryParams.push(severity)
      }
      if (verificationState) {
        query += ' AND verification_state = ?'
        queryParams.push(verificationState)
      }
      if (category) {
        query += ' AND category = ?'
        queryParams.push(category)
      }

      query += ' ORDER BY CASE severity WHEN \'critical\' THEN 1 WHEN \'high\' THEN 2 WHEN \'medium\' THEN 3 WHEN \'low\' THEN 4 ELSE 5 END, created_at DESC'
      query += ' LIMIT ? OFFSET ?'
      queryParams.push(limit, offset)

      const rows = db().prepare(query).all(...queryParams)
      const findings = rows.map(mapFinding)

      const countQuery = query.replace(/SELECT \*/, 'SELECT COUNT(*) as count').replace(/ LIMIT .+$/, '')
      const total = db().prepare(countQuery).get(...queryParams.slice(0, -2)) as any

      return { success: true, data: { findings, total: total?.count || 0 } }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.FINDING_GET, async (_event, id: string): Promise<IpcResponse> => {
    try {
      const row = db().prepare('SELECT * FROM findings WHERE id = ?').get(id)
      if (!row) return { success: false, error: 'Finding not found' }
      return { success: true, data: mapFinding(row) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.FINDING_UPDATE, async (_event, id: string, updates: any): Promise<IpcResponse> => {
    try {
      const now = new Date().toISOString()
      const fields: string[] = ['updated_at = ?']
      const values: any[] = [now]

      const allowedFields = [
        'title', 'category', 'cwe', 'severity', 'cvss', 'affected_url',
        'method', 'parameter', 'description', 'technical_impact', 'evidence',
        'reproduction_steps', 'remediation', 'confidence', 'verification_state'
      ]

      const fieldMap: Record<string, string> = {
        title: 'title',
        category: 'category',
        cwe: 'cwe',
        severity: 'severity',
        cvss: 'cvss',
        affectedUrl: 'affected_url',
        method: 'method',
        parameter: 'parameter',
        description: 'description',
        technicalImpact: 'technical_impact',
        evidence: 'evidence',
        reproductionSteps: 'reproduction_steps',
        remediation: 'remediation',
        confidence: 'confidence',
        verificationState: 'verification_state'
      }

      for (const [jsKey, dbKey] of Object.entries(fieldMap)) {
        if (updates[jsKey] !== undefined) {
          fields.push(`${dbKey} = ?`)
          values.push(updates[jsKey])
        }
      }

      values.push(id)
      db().prepare(`UPDATE findings SET ${fields.join(', ')} WHERE id = ?`).run(...values)

      const row = db().prepare('SELECT * FROM findings WHERE id = ?').get(id)
      return { success: true, data: mapFinding(row) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannels.FINDING_DELETE, async (_event, id: string): Promise<IpcResponse> => {
    try {
      const result = db().prepare('DELETE FROM findings WHERE id = ?').run(id)
      return { success: true, data: result.changes > 0 }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
