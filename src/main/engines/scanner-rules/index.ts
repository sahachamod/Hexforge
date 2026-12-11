import { passiveRules } from './passive-rules'
import { activeRules } from './active-rules'

export interface ScanTransaction {
  id: string
  host: string
  port: number
  method: string
  url: string
  path: string
  scheme: string
  requestHeaders: Record<string, string>
  requestBody: string | null
  requestContentType: string | null
  responseStatusCode: number | null
  responseStatusText: string | null
  responseHeaders: Record<string, string> | null
  responseBody: string | null
  responseContentType: string | null
  responseLength: number | null
}

export interface ScanFinding {
  found: boolean
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  confidence: 'certain' | 'firm' | 'tentative'
  evidence: string
  description: string
  remediation: string
  affectedUrl: string
  parameter?: string
}

export type SendRequestFn = (opts: {
  method: string
  url: string
  headers: Record<string, string>
  body?: string | null
}) => Promise<{
  statusCode: number
  headers: Record<string, string>
  body: string
  duration: number
}>

export interface ScannerRule {
  id: string
  name: string
  description: string
  category: string
  cwe: string
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  confidence: 'certain' | 'firm' | 'tentative'
  type: 'passive' | 'active'
  check: (transaction: ScanTransaction, sendRequest?: SendRequestFn) => Promise<ScanFinding[]>
}

export function getAllRules(): ScannerRule[] {
  return [...passiveRules, ...activeRules]
}

export function getPassiveRules(): ScannerRule[] {
  return passiveRules
}

export function getActiveRules(): ScannerRule[] {
  return activeRules
}

export function getRulesByCategory(category: string): ScannerRule[] {
  return getAllRules().filter(r => r.category === category)
}

export function getRuleById(id: string): ScannerRule | undefined {
  return getAllRules().find(r => r.id === id)
}
