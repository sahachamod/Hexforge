import { create } from 'zustand'
import type { Project, AppSettings, ProxyStatus } from '../../shared/types/models'

export type NavSection =
  | 'dashboard' | 'dashboard-activity' | 'dashboard-tasks'
  | 'target' | 'target-sitemap' | 'target-scope' | 'target-endpoints' | 'target-params' | 'target-tech'
  | 'proxy' | 'proxy-intercept' | 'proxy-history' | 'proxy-websocket' | 'proxy-rules' | 'proxy-certs' | 'proxy-settings'
  | 'browser' | 'browser-profiles' | 'browser-config' | 'browser-certs'
  | 'repeater' | 'intruder' | 'scanner' | 'crawler' | 'api-tester' | 'auth-tester' | 'ws-tester'
  | 'graphql-editor' | 'response-renderer' | 'macro-editor' | 'auth-tokens'
  | 'decoder' | 'comparer' | 'sequencer' | 'inspector' | 'logger' | 'organizer' | 'search' | 'dom-analysis' | 'clickjacking' | 'match-replace' | 'collaborator' | 'session-analyzer'
  | 'filter-script' | 'plugin-manager' | 'proxy-chaining'
  | 'findings' | 'findings-verified' | 'findings-review' | 'findings-false-positive' | 'findings-accepted' | 'findings-remediation'
  | 'cheatsheets' | 'cheatsheets-xss' | 'cheatsheets-sqli' | 'cheatsheets-xsstrike'
  | 'research' | 'research-rules' | 'research-tests' | 'research-extensions'
  | 'reports' | 'reports-generate' | 'reports-templates' | 'reports-export' | 'reports-history'
  | 'extensions' | 'extensions-installed' | 'extensions-store'
  | 'ai-assistant' | 'ai-auto-scan' | 'ai-analyzer'
  | 'settings' | 'settings-network' | 'settings-proxy' | 'settings-browser' | 'settings-certs'
  | 'settings-scanner' | 'settings-intruder' | 'settings-storage' | 'settings-extensions'
  | 'settings-privacy' | 'settings-updates' | 'settings-shortcuts' | 'settings-ai'

export interface RepeaterQueueItem {
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
}

interface AppState {
  activeProject: Project | null
  projects: Project[]
  currentView: NavSection
  sidebarCollapsed: boolean
  theme: 'dark' | 'light'
  proxyStatus: ProxyStatus
  notifications: Notification[]
  repeaterQueue: RepeaterQueueItem[]
  aiPanelOpen: boolean

  setActiveProject: (project: Project | null) => void
  setProjects: (projects: Project[]) => void
  setCurrentView: (view: NavSection) => void
  toggleSidebar: () => void
  setTheme: (theme: 'dark' | 'light') => void
  setProxyStatus: (status: ProxyStatus) => void
  addNotification: (notification: Notification) => void
  removeNotification: (id: string) => void
  sendToRepeater: (item: RepeaterQueueItem) => void
  popRepeaterQueue: () => RepeaterQueueItem | undefined
  toggleAIPanel: () => void
  setAIPanelOpen: (open: boolean) => void
}

interface Notification {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title: string
  message?: string
  timestamp: number
}

export const useAppStore = create<AppState>((set) => ({
  activeProject: null,
  projects: [],
  currentView: 'dashboard',
  sidebarCollapsed: false,
  theme: 'dark',
  proxyStatus: {
    running: false,
    address: '127.0.0.1',
    port: 8080,
    interceptEnabled: false,
    totalRequests: 0,
    interceptedCount: 0
  },
  notifications: [],
  repeaterQueue: [],
  aiPanelOpen: false,

  setActiveProject: (project) => set({ activeProject: project }),
  setProjects: (projects) => set({ projects }),
  setCurrentView: (view) => set({ currentView: view }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setTheme: (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    set({ theme })
  },
  setProxyStatus: (proxyStatus) => set({ proxyStatus }),
  addNotification: (notification) =>
    set((state) => ({ notifications: [notification, ...state.notifications].slice(0, 50) })),
  removeNotification: (id) =>
    set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) })),
  sendToRepeater: (item) =>
    set((state) => ({ repeaterQueue: [...state.repeaterQueue, item] })),
  popRepeaterQueue: () => {
    const state = useAppStore.getState()
    const [first, ...rest] = state.repeaterQueue
    useAppStore.setState({ repeaterQueue: rest })
    return first
  },
  toggleAIPanel: () => set((state) => ({ aiPanelOpen: !state.aiPanelOpen })),
  setAIPanelOpen: (open) => set({ aiPanelOpen: open })
}))
