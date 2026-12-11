import { randomUUID } from 'crypto'
import { db } from '../database'
import type { Project } from '../../shared/types/models'

interface ProjectRow {
  id: string
  name: string
  description: string
  scope_include_patterns: string
  scope_exclude_patterns: string
  scope_include_hosts: string
  scope_exclude_hosts: string
  is_active: number
  created_at: string
  updated_at: string
}

function rowToProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    scope: {
      includePatterns: JSON.parse(row.scope_include_patterns),
      excludePatterns: JSON.parse(row.scope_exclude_patterns),
      includeHosts: JSON.parse(row.scope_include_hosts),
      excludeHosts: JSON.parse(row.scope_exclude_hosts)
    },
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function createProject(name: string, description = ''): Project {
  const now = new Date().toISOString()
  const id = randomUUID()

  db().prepare('UPDATE projects SET is_active = 0').run()

  db().prepare(`
    INSERT INTO projects (id, name, description, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?)
  `).run(id, name, description, now, now)

  return getProject(id)!
}

export function listProjects(): Project[] {
  const rows = db().prepare('SELECT * FROM projects ORDER BY updated_at DESC').all() as ProjectRow[]
  return rows.map(rowToProject)
}

export function getProject(id: string): Project | null {
  const row = db().prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined
  return row ? rowToProject(row) : null
}

export function getActiveProject(): Project | null {
  const row = db().prepare('SELECT * FROM projects WHERE is_active = 1').get() as ProjectRow | undefined
  return row ? rowToProject(row) : null
}

export function updateProject(id: string, updates: Partial<Pick<Project, 'name' | 'description' | 'scope'>>): Project | null {
  const now = new Date().toISOString()
  const sets: string[] = ['updated_at = ?']
  const params: unknown[] = [now]

  if (updates.name !== undefined) {
    sets.push('name = ?')
    params.push(updates.name)
  }
  if (updates.description !== undefined) {
    sets.push('description = ?')
    params.push(updates.description)
  }
  if (updates.scope) {
    sets.push('scope_include_patterns = ?')
    params.push(JSON.stringify(updates.scope.includePatterns))
    sets.push('scope_exclude_patterns = ?')
    params.push(JSON.stringify(updates.scope.excludePatterns))
    sets.push('scope_include_hosts = ?')
    params.push(JSON.stringify(updates.scope.includeHosts))
    sets.push('scope_exclude_hosts = ?')
    params.push(JSON.stringify(updates.scope.excludeHosts))
  }

  params.push(id)
  db().prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`).run(...params)
  return getProject(id)
}

export function deleteProject(id: string): boolean {
  const result = db().prepare('DELETE FROM projects WHERE id = ?').run(id)
  return result.changes > 0
}

export function switchProject(id: string): Project | null {
  db().prepare('UPDATE projects SET is_active = 0').run()
  db().prepare('UPDATE projects SET is_active = 1 WHERE id = ?').run(id)
  return getProject(id)
}
