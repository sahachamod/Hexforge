export const IpcChannels = {
  // Projects
  PROJECT_CREATE: 'project:create',
  PROJECT_LIST: 'project:list',
  PROJECT_GET: 'project:get',
  PROJECT_UPDATE: 'project:update',
  PROJECT_DELETE: 'project:delete',
  PROJECT_SWITCH: 'project:switch',
  PROJECT_GET_ACTIVE: 'project:get-active',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  SETTINGS_GET_ALL: 'settings:get-all',

  // Proxy
  PROXY_START: 'proxy:start',
  PROXY_STOP: 'proxy:stop',
  PROXY_STATUS: 'proxy:status',
  PROXY_TOGGLE_INTERCEPT: 'proxy:toggle-intercept',
  PROXY_FORWARD_REQUEST: 'proxy:forward-request',
  PROXY_DROP_REQUEST: 'proxy:drop-request',
  PROXY_UPDATE_REQUEST: 'proxy:update-request',
  PROXY_GET_INTERCEPT_QUEUE: 'proxy:get-intercept-queue',

  // HTTP History
  HISTORY_LIST: 'history:list',
  HISTORY_GET: 'history:get',
  HISTORY_DELETE: 'history:delete',
  HISTORY_CLEAR: 'history:clear',
  HISTORY_SEARCH: 'history:search',
  HISTORY_EXPORT: 'history:export',

  // Repeater
  REPEATER_SEND: 'repeater:send',
  REPEATER_CANCEL: 'repeater:cancel',

  // Intruder
  INTRUDER_START: 'intruder:start',
  INTRUDER_STOP: 'intruder:stop',
  INTRUDER_STATUS: 'intruder:status',

  // Scanner
  SCANNER_START: 'scanner:start',
  SCANNER_STOP: 'scanner:stop',
  SCANNER_STATUS: 'scanner:status',
  SCANNER_FINDINGS: 'scanner:findings',

  // Findings
  FINDING_CREATE: 'finding:create',
  FINDING_LIST: 'finding:list',
  FINDING_GET: 'finding:get',
  FINDING_UPDATE: 'finding:update',
  FINDING_DELETE: 'finding:delete',

  // Certificate
  CERT_STATUS: 'cert:status',
  CERT_GENERATE_CA: 'cert:generate-ca',
  CERT_EXPORT: 'cert:export',
  CERT_TRUST: 'cert:trust',
  CERT_REMOVE: 'cert:remove',

  // Browser
  BROWSER_LAUNCH: 'browser:launch',
  BROWSER_CLOSE: 'browser:close',
  BROWSER_STATUS: 'browser:status',
  BROWSER_DETECT: 'browser:detect',

  // App
  APP_GET_VERSION: 'app:get-version',
  APP_GET_PATH: 'app:get-path',
  APP_OPEN_EXTERNAL: 'app:open-external',
  APP_PLATFORM: 'app:platform',

  // Window
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',

  // AI Assistant
  AI_CHAT: 'ai:chat',
  AI_CHAT_STREAM: 'ai:chat-stream',
  AI_ANALYZE_REQUEST: 'ai:analyze-request',
  AI_AUTO_SCAN: 'ai:auto-scan',
  AI_PENTEST_SCAN: 'ai:pentest-scan',
  AI_GENERATE_PAYLOADS: 'ai:generate-payloads',
  AI_STOP: 'ai:stop',

  // Events (main -> renderer)
  EVENT_AI_STREAM: 'event:ai-stream',
  EVENT_PROXY_REQUEST: 'event:proxy-request',
  EVENT_PROXY_RESPONSE: 'event:proxy-response',
  EVENT_PROXY_STATUS: 'event:proxy-status',
  EVENT_INTERCEPTED_REQUEST: 'event:intercepted-request',
  EVENT_SCAN_PROGRESS: 'event:scan-progress',
  EVENT_SCAN_FINDING: 'event:scan-finding',
  EVENT_INTRUDER_PROGRESS: 'event:intruder-progress',
  EVENT_INTRUDER_RESULT: 'event:intruder-result',
  EVENT_NOTIFICATION: 'event:notification'
} as const

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels]

export interface IpcResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
}
