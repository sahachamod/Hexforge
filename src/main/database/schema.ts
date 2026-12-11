import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  scopeIncludePatterns: text('scope_include_patterns').notNull().default('[]'),
  scopeExcludePatterns: text('scope_exclude_patterns').notNull().default('[]'),
  scopeIncludeHosts: text('scope_include_hosts').notNull().default('[]'),
  scopeExcludeHosts: text('scope_exclude_hosts').notNull().default('[]'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const httpTransactions = sqliteTable('http_transactions', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  host: text('host').notNull(),
  port: integer('port').notNull(),
  method: text('method').notNull(),
  url: text('url').notNull(),
  path: text('path').notNull(),
  scheme: text('scheme').notNull(),
  requestHeaders: text('request_headers').notNull().default('{}'),
  requestBody: text('request_body'),
  requestContentType: text('request_content_type'),
  responseStatusCode: integer('response_status_code'),
  responseStatusText: text('response_status_text'),
  responseHeaders: text('response_headers'),
  responseBody: text('response_body'),
  responseContentType: text('response_content_type'),
  responseLength: integer('response_length'),
  duration: integer('duration'),
  timestamp: text('timestamp').notNull(),
  source: text('source').notNull(),
  notes: text('notes'),
  highlighted: integer('highlighted', { mode: 'boolean' }).notNull().default(false),
  tags: text('tags').notNull().default('[]')
})

export const findings = sqliteTable('findings', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  category: text('category').notNull(),
  cwe: text('cwe'),
  severity: text('severity').notNull(),
  cvss: real('cvss'),
  affectedUrl: text('affected_url').notNull(),
  method: text('method'),
  parameter: text('parameter'),
  description: text('description').notNull(),
  technicalImpact: text('technical_impact'),
  evidence: text('evidence'),
  reproductionSteps: text('reproduction_steps'),
  remediation: text('remediation'),
  confidence: text('confidence').notNull().default('tentative'),
  verificationState: text('verification_state').notNull().default('potential'),
  transactionId: text('transaction_id').references(() => httpTransactions.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const repeaterTabs = sqliteTable('repeater_tabs', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  method: text('method').notNull(),
  url: text('url').notNull(),
  headers: text('headers').notNull().default('{}'),
  body: text('body'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const repeaterHistory = sqliteTable('repeater_history', {
  id: text('id').primaryKey(),
  tabId: text('tab_id').notNull().references(() => repeaterTabs.id, { onDelete: 'cascade' }),
  requestMethod: text('request_method').notNull(),
  requestUrl: text('request_url').notNull(),
  requestHeaders: text('request_headers').notNull(),
  requestBody: text('request_body'),
  responseStatusCode: integer('response_status_code'),
  responseStatusText: text('response_status_text'),
  responseHeaders: text('response_headers'),
  responseBody: text('response_body'),
  responseDuration: integer('response_duration'),
  responseSize: integer('response_size'),
  error: text('error'),
  sentAt: text('sent_at').notNull()
})

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull()
})
