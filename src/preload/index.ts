import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels } from '../shared/types/ipc'
import type { IpcResponse } from '../shared/types/ipc'
import type { Project, AppSettings } from '../shared/types/models'

const api = {
  // Projects
  projects: {
    create: (name: string, description?: string): Promise<IpcResponse<Project>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_CREATE, name, description),
    list: (): Promise<IpcResponse<Project[]>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_LIST),
    get: (id: string): Promise<IpcResponse<Project>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_GET, id),
    update: (id: string, updates: Partial<Pick<Project, 'name' | 'description' | 'scope'>>): Promise<IpcResponse<Project>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_UPDATE, id, updates),
    delete: (id: string): Promise<IpcResponse<boolean>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_DELETE, id),
    switch: (id: string): Promise<IpcResponse<Project>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_SWITCH, id),
    getActive: (): Promise<IpcResponse<Project | null>> =>
      ipcRenderer.invoke(IpcChannels.PROJECT_GET_ACTIVE)
  },

  // Settings
  settings: {
    get: <K extends keyof AppSettings>(key: K): Promise<IpcResponse<AppSettings[K]>> =>
      ipcRenderer.invoke(IpcChannels.SETTINGS_GET, key),
    set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.SETTINGS_SET, key, value),
    getAll: (): Promise<IpcResponse<AppSettings>> =>
      ipcRenderer.invoke(IpcChannels.SETTINGS_GET_ALL)
  },

  // Proxy
  proxy: {
    start: (config?: unknown): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_START, config),
    stop: (): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_STOP),
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_STATUS),
    toggleIntercept: (enabled: boolean): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_TOGGLE_INTERCEPT, enabled),
    forwardRequest: (id: string, modified?: unknown): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_FORWARD_REQUEST, id, modified),
    dropRequest: (id: string): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_DROP_REQUEST, id),
    getInterceptQueue: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.PROXY_GET_INTERCEPT_QUEUE),
  },

  // HTTP History
  history: {
    list: (params?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.HISTORY_LIST, params),
    get: (id: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.HISTORY_GET, id),
    delete: (id: string): Promise<IpcResponse<boolean>> =>
      ipcRenderer.invoke(IpcChannels.HISTORY_DELETE, id),
    clear: (): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.HISTORY_CLEAR),
    search: (query: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.HISTORY_SEARCH, query)
  },

  // Repeater
  repeater: {
    send: (request: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.REPEATER_SEND, request),
    cancel: (id: string): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.REPEATER_CANCEL, id)
  },

  // Intruder
  intruder: {
    start: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.INTRUDER_START, config),
    stop: (attackId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.INTRUDER_STOP, attackId),
    status: (attackId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.INTRUDER_STATUS, attackId)
  },

  // Scanner
  scanner: {
    start: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.SCANNER_START, config),
    stop: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.SCANNER_STOP),
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.SCANNER_STATUS),
    findings: (params?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.SCANNER_FINDINGS, params)
  },

  // Crawler
  crawler: {
    start: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('crawler:start', config),
    stop: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('crawler:stop'),
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('crawler:status')
  },

  // Findings
  findings: {
    create: (finding: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.FINDING_CREATE, finding),
    list: (params?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.FINDING_LIST, params),
    get: (id: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.FINDING_GET, id),
    update: (id: string, updates: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.FINDING_UPDATE, id, updates),
    delete: (id: string): Promise<IpcResponse<boolean>> =>
      ipcRenderer.invoke(IpcChannels.FINDING_DELETE, id)
  },

  // Certificates
  certs: {
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.CERT_STATUS),
    generateCA: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.CERT_GENERATE_CA),
    export: (path: string): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.CERT_EXPORT, path),
    remove: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.CERT_REMOVE)
  },

  // Browser
  browser: {
    detect: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.BROWSER_DETECT),
    launch: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.BROWSER_LAUNCH, config),
    close: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.BROWSER_CLOSE),
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.BROWSER_STATUS)
  },

  // XSStrike Scanner
  xsstrike: {
    scan: (options: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('xsstrike:scan', options),
    cancel: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('xsstrike:cancel'),
    detectWaf: (url: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('xsstrike:detect-waf', url),
  },

  // WebSocket
  websocket: {
    history: (params?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:history', params),
    connections: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:connections'),
    interceptToggle: (enabled: boolean): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:intercept-toggle', enabled),
    forward: (frameId: string, modified?: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:forward', frameId, modified),
    drop: (frameId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:drop', frameId),
    sendCustom: (connectionId: string, payload: string, opcode?: number): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('websocket:send-custom', connectionId, payload, opcode),
  },

  // Match & Replace
  matchReplace: {
    list: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:list'),
    create: (rule: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:create', rule),
    update: (id: string, updates: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:update', id, updates),
    delete: (id: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:delete', id),
    toggle: (id: string, enabled: boolean): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:toggle', id, enabled),
    reorder: (orderedIds: string[]): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:reorder', orderedIds),
    test: (pattern: string, isRegex: boolean, input: string, replaceValue: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('match-replace:test', pattern, isRegex, input, replaceValue),
  },

  // Collaborator (OOB Testing)
  collaborator: {
    start: (port?: number): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:start', port),
    stop: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:stop'),
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:status'),
    generateToken: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:generate-token'),
    poll: (token: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:poll', token),
    listInteractions: (params?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:list-interactions', params),
    clear: (token?: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('collaborator:clear', token),
  },

  // Export
  export: {
    historyHar: (filters?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('export:history-har', filters),
    historyJson: (filters?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('export:history-json', filters),
    historyCsv: (filters?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('export:history-csv', filters),
    findingsJson: (filters?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('export:findings-json', filters),
    findingsCsv: (filters?: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('export:findings-csv', filters),
  },

  // Reports
  reports: {
    generate: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('report:generate', config),
    templates: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('report:templates'),
  },

  // Sequencer
  sequencer: {
    capture: (config: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('sequencer:capture', config),
    analyze: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('sequencer:analyze', params),
    status: (sessionId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('sequencer:status', sessionId),
    cancel: (sessionId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('sequencer:cancel', sessionId),
  },

  // Session / Auth Analysis
  session: {
    analyzeCookies: (url: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:analyze-cookies', url),
    csrfCheck: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:csrf-check', params),
    tokenPredict: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:token-predict', params),
  },

  // Session Persistence
  sessionPersist: {
    checkPrevious: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:check-previous'),
    resumePrevious: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:resume-previous'),
    startFresh: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('session:start-fresh'),
  },

  // AI Agent Detection
  aiDetect: {
    scanAgents: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:detect-agents'),
    detectApiKeys: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:detect-api-keys'),
    detectModels: (agentId: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:detect-models', agentId),
  },

  // AI Assistant (uses local Claude CLI — no API key needed)
  ai: {
    status: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:status'),
    chat: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_CHAT, params),
    chatStream: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_CHAT_STREAM, params),
    analyzeRequest: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_ANALYZE_REQUEST, params),
    autoScan: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_AUTO_SCAN, params),
    pentestScan: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_PENTEST_SCAN, params),
    generatePayloads: (params: unknown): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_GENERATE_PAYLOADS, params),
    stop: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke(IpcChannels.AI_STOP),
    cfConnect: (url: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:cf-connect', url),
    cfExtract: (url: string): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:cf-extract', url),
    cfClose: (): Promise<IpcResponse<unknown>> =>
      ipcRenderer.invoke('ai:cf-close'),
  },

  // App
  app: {
    getVersion: (): Promise<IpcResponse<string>> =>
      ipcRenderer.invoke(IpcChannels.APP_GET_VERSION),
    getPlatform: (): Promise<IpcResponse<string>> =>
      ipcRenderer.invoke(IpcChannels.APP_PLATFORM),
    openExternal: (url: string): Promise<IpcResponse<void>> =>
      ipcRenderer.invoke(IpcChannels.APP_OPEN_EXTERNAL, url)
  },

  // Window
  window: {
    minimize: (): void => ipcRenderer.send(IpcChannels.WINDOW_MINIMIZE),
    maximize: (): void => ipcRenderer.send(IpcChannels.WINDOW_MAXIMIZE),
    close: (): void => ipcRenderer.send(IpcChannels.WINDOW_CLOSE)
  },

  // Events
  on: (channel: string, callback: (...args: unknown[]) => void): (() => void) => {
    if (!channel.startsWith('event:') && !channel.startsWith('xsstrike:') && !channel.startsWith('collaborator:') && !channel.startsWith('websocket:') && !channel.startsWith('sequencer:') && !channel.startsWith('ai:') && !channel.startsWith('session:')) {
      console.warn(`Blocked event subscription to: ${channel}`)
      return () => {}
    }
    const listener = (_event: Electron.IpcRendererEvent, ...args: unknown[]) => callback(...args)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

contextBridge.exposeInMainWorld('omega', api)

export type OmegaAPI = typeof api
