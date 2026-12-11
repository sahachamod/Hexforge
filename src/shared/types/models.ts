export interface Project {
  id: string
  name: string
  description: string
  scope: ScopeConfig
  createdAt: string
  updatedAt: string
  isActive: boolean
}

export interface ScopeConfig {
  includePatterns: string[]
  excludePatterns: string[]
  includeHosts: string[]
  excludeHosts: string[]
}

export interface HttpTransaction {
  id: string
  projectId: string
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
  duration: number | null
  timestamp: string
  source: 'proxy' | 'repeater' | 'intruder' | 'scanner' | 'crawler' | 'browser'
  notes: string | null
  highlighted: boolean
  tags: string[]
}

export interface ProxyConfig {
  listenAddress: string
  listenPort: number
  interceptEnabled: boolean
  interceptRequests: boolean
  interceptResponses: boolean
  interceptRules: InterceptRule[]
  upstreamProxy: UpstreamProxy | null
  connectionTimeout: number
  maxBodySize: number
}

export interface InterceptRule {
  id: string
  enabled: boolean
  type: 'include' | 'exclude'
  field: 'host' | 'method' | 'url' | 'path' | 'status' | 'content-type'
  operator: 'contains' | 'equals' | 'matches' | 'starts-with' | 'ends-with'
  value: string
}

export interface UpstreamProxy {
  host: string
  port: number
  type: 'http' | 'socks5'
  username?: string
  password?: string
}

export interface InterceptedRequest {
  id: string
  transactionId: string
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
  timestamp: string
}

export interface ProxyStatus {
  running: boolean
  address: string
  port: number
  interceptEnabled: boolean
  totalRequests: number
  interceptedCount: number
}

export interface Finding {
  id: string
  projectId: string
  title: string
  category: string
  cwe: string | null
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  cvss: number | null
  affectedUrl: string
  method: string | null
  parameter: string | null
  description: string
  technicalImpact: string | null
  evidence: string | null
  reproductionSteps: string | null
  remediation: string | null
  confidence: 'certain' | 'firm' | 'tentative'
  verificationState: 'potential' | 'needs-review' | 'verified' | 'false-positive' | 'accepted-risk' | 'fixed'
  transactionId: string | null
  createdAt: string
  updatedAt: string
}

export interface RepeaterRequest {
  id: string
  name: string
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
  history: RepeaterHistoryEntry[]
}

export interface RepeaterHistoryEntry {
  id: string
  sentAt: string
  request: {
    method: string
    url: string
    headers: Record<string, string>
    body: string | null
  }
  response: {
    statusCode: number
    statusText: string
    headers: Record<string, string>
    body: string | null
    duration: number
    size: number
  } | null
  error: string | null
}

export type IntruderAttackType = 'sniper' | 'battering-ram' | 'pitchfork' | 'cluster-bomb'

export interface IntruderConfig {
  id: string
  name: string
  attackType: IntruderAttackType
  requestTemplate: string
  positions: IntruderPosition[]
  payloadSets: IntruderPayloadSet[]
  throttleMs: number
  concurrency: number
  maxRequests: number
  followRedirects: boolean
  grepPatterns: string[]
}

export interface IntruderPosition {
  start: number
  end: number
  payloadSetIndex: number
}

export interface IntruderPayloadSet {
  id: string
  name: string
  type: 'list' | 'numbers' | 'characters'
  items: string[]
  numberRange?: { from: number; to: number; step: number }
  prefix: string
  suffix: string
  encoding: 'none' | 'url' | 'base64' | 'html'
}

export interface IntruderResult {
  index: number
  payload: string
  statusCode: number | null
  responseLength: number | null
  duration: number | null
  error: string | null
  grepMatches: string[]
}

export interface ScanConfig {
  id: string
  projectId: string
  targetUrl: string
  scanType: 'passive' | 'active' | 'full'
  checkCategories: string[]
  maxRequests: number
  concurrency: number
  followRedirects: boolean
  respectScope: boolean
}

export interface ScanProgress {
  scanId: string
  status: 'queued' | 'running' | 'paused' | 'completed' | 'cancelled' | 'error'
  totalChecks: number
  completedChecks: number
  findingsCount: number
  startedAt: string
  elapsedMs: number
}

export interface AIConfig {
  apiKey: string
  model: string
  enabled: boolean
  maxTokens: number
  temperature: number
}

export const DEFAULT_AI_CONFIG: AIConfig = {
  apiKey: '',
  model: 'claude-sonnet-4-20250514',
  enabled: false,
  maxTokens: 4096,
  temperature: 0.3
}

export const AI_MODELS = [
  { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', desc: 'Fast & capable' },
  { id: 'claude-opus-4-20250514', name: 'Claude Opus 4', desc: 'Most intelligent' },
  { id: 'claude-haiku-3-5-20241022', name: 'Claude Haiku 3.5', desc: 'Fastest & cheapest' },
] as const

export interface AppSettings {
  theme: 'dark' | 'light' | 'system'
  proxy: ProxyConfig
  scanner: {
    defaultConcurrency: number
    defaultMaxRequests: number
    passiveScanEnabled: boolean
  }
  browser: {
    useProxy: boolean
    profileDir: string | null
  }
  general: {
    maxHistoryItems: number
    autoSaveInterval: number
    confirmDeletion: boolean
  }
  ai: AIConfig
}

export const DEFAULT_PROXY_CONFIG: ProxyConfig = {
  listenAddress: '127.0.0.1',
  listenPort: 8080,
  interceptEnabled: false,
  interceptRequests: true,
  interceptResponses: false,
  interceptRules: [],
  upstreamProxy: null,
  connectionTimeout: 30000,
  maxBodySize: 10 * 1024 * 1024
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  proxy: DEFAULT_PROXY_CONFIG,
  scanner: {
    defaultConcurrency: 5,
    defaultMaxRequests: 10000,
    passiveScanEnabled: true
  },
  browser: {
    useProxy: true,
    profileDir: null
  },
  general: {
    maxHistoryItems: 50000,
    autoSaveInterval: 30000,
    confirmDeletion: true
  },
  ai: DEFAULT_AI_CONFIG
}
