import React, { useState } from 'react'
import {
  LayoutDashboard, Target, Shield, Globe, FlaskConical, Wrench,
  AlertTriangle, FileSearch, FileText, Settings, ChevronDown, ChevronRight,
  Activity, ListTodo, Map, Crosshair, Waypoints, Cpu,
  Eye, History, Plug, Scroll, Lock, Sliders,
  Users, FolderCog, Server,
  Repeat2, Zap, Scan, Bug, TestTube2, KeyRound, Radio,
  Binary, GitCompare, BarChart3, Search, BookOpen, FolderOpen,
  Code2, MousePointer2,
  CheckCircle2, AlertCircle, XCircle, ShieldCheck, Bandage,
  FlaskRound, Ruler, Puzzle, BookMarked,
  FileOutput, LayoutTemplate, ClockArrowUp,
  Monitor, Wifi, Fingerprint, Database, Package, EyeOff, Download, Keyboard,
  PanelLeftClose, PanelLeft,
  Bot, Sparkles, BrainCircuit,
  Network, ArrowRightLeft, Workflow, Cookie, GlobeLock,
  Filter, FileCode2, Blocks, Store, SquareFunction
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore, type NavSection } from '../../stores/app-store'

interface NavItem {
  id: NavSection
  label: string
  icon: React.ElementType
  children?: NavItem[]
}

const navStructure: NavItem[] = [
  {
    id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard,
    children: [
      { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { id: 'dashboard-activity', label: 'Live Activity', icon: Activity },
      { id: 'dashboard-tasks', label: 'Running Tasks', icon: ListTodo }
    ]
  },
  {
    id: 'ai-assistant', label: 'AI Assistant', icon: BrainCircuit,
    children: [
      { id: 'ai-assistant', label: 'AI Chat', icon: Bot },
      { id: 'ai-auto-scan', label: 'Auto Pentest', icon: Sparkles },
      { id: 'ai-analyzer', label: 'Traffic Analyzer', icon: Zap },
    ]
  },
  {
    id: 'target', label: 'Target', icon: Target,
    children: [
      { id: 'target', label: 'Target', icon: Target },
      { id: 'target-sitemap', label: 'Site Map', icon: Map },
      { id: 'target-scope', label: 'Scope', icon: Crosshair },
      { id: 'target-endpoints', label: 'Endpoints', icon: Waypoints },
      { id: 'target-params', label: 'Parameters', icon: Cpu },
      { id: 'target-tech', label: 'Technologies', icon: Cpu }
    ]
  },
  {
    id: 'proxy', label: 'Proxy', icon: Shield,
    children: [
      { id: 'proxy-intercept', label: 'Intercept', icon: Eye },
      { id: 'proxy-history', label: 'HTTP History', icon: History },
      { id: 'proxy-websocket', label: 'WebSocket History', icon: Plug },
      { id: 'match-replace', label: 'Match & Replace', icon: Scroll },
      { id: 'proxy-chaining', label: 'Proxy Chaining', icon: Network },
      { id: 'proxy-certs', label: 'TLS Certificates', icon: Lock },
      { id: 'proxy-settings', label: 'Proxy Settings', icon: Sliders }
    ]
  },
  {
    id: 'browser', label: 'Browser', icon: Globe,
    children: [
      { id: 'browser', label: 'HexForge Browser', icon: Globe },
      { id: 'browser-profiles', label: 'Browser Profiles', icon: Users },
      { id: 'browser-config', label: 'Configuration', icon: FolderCog },
      { id: 'browser-certs', label: 'Certificate Status', icon: Lock }
    ]
  },
  {
    id: 'repeater', label: 'Testing', icon: FlaskConical,
    children: [
      { id: 'repeater', label: 'Repeater', icon: Repeat2 },
      { id: 'intruder', label: 'Intruder', icon: Zap },
      { id: 'scanner', label: 'Scanner', icon: Scan },
      { id: 'crawler', label: 'Crawler', icon: Bug },
      { id: 'api-tester', label: 'API Tester', icon: TestTube2 },
      { id: 'graphql-editor', label: 'GraphQL Editor', icon: Workflow },
      { id: 'response-renderer', label: 'Response Viewer', icon: GlobeLock },
      { id: 'session-analyzer', label: 'Session Analyzer', icon: KeyRound },
      { id: 'ws-tester', label: 'WebSocket Tester', icon: Radio },
      { id: 'macro-editor', label: 'Macros & Sessions', icon: SquareFunction },
      { id: 'auth-tokens', label: 'Auth Tokens', icon: Cookie },
    ]
  },
  {
    id: 'decoder', label: 'Tools', icon: Wrench,
    children: [
      { id: 'decoder', label: 'Decoder', icon: Binary },
      { id: 'comparer', label: 'Comparer', icon: GitCompare },
      { id: 'sequencer', label: 'Sequencer', icon: BarChart3 },
      { id: 'filter-script', label: 'Filter & Script', icon: Filter },
      { id: 'inspector', label: 'Inspector', icon: Search },
      { id: 'logger', label: 'Logger', icon: BookOpen },
      { id: 'organizer', label: 'Organizer', icon: FolderOpen },
      { id: 'search', label: 'Search', icon: Search },
      { id: 'dom-analysis', label: 'DOM Analysis', icon: Code2 },
      { id: 'clickjacking', label: 'Clickjacking', icon: MousePointer2 }
    ]
  },
  {
    id: 'findings', label: 'Vulnerabilities', icon: AlertTriangle,
    children: [
      { id: 'findings', label: 'All Findings', icon: AlertTriangle },
      { id: 'findings-verified', label: 'Verified', icon: CheckCircle2 },
      { id: 'findings-review', label: 'Needs Review', icon: AlertCircle },
      { id: 'findings-false-positive', label: 'False Positives', icon: XCircle },
      { id: 'findings-accepted', label: 'Accepted Risks', icon: ShieldCheck },
      { id: 'findings-remediation', label: 'Remediation', icon: Bandage }
    ]
  },
  {
    id: 'collaborator', label: 'Collaborator', icon: Radio,
    children: [
      { id: 'collaborator', label: 'OOB Server', icon: Radio },
    ]
  },
  {
    id: 'research', label: 'Research', icon: FileSearch,
    children: [
      { id: 'research', label: 'Research Cases', icon: FlaskRound },
      { id: 'research-rules', label: 'Custom Rules', icon: Ruler },
      { id: 'research-tests', label: 'Test Cases', icon: BookMarked },
      { id: 'research-extensions', label: 'Extensions', icon: Puzzle },
      { id: 'plugin-manager', label: 'Plugin Store', icon: Store },
    ]
  },
  {
    id: 'cheatsheets', label: 'Cheat Sheets', icon: BookMarked,
    children: [
      { id: 'cheatsheets', label: 'All Payloads', icon: BookMarked },
      { id: 'cheatsheets-xss', label: 'XSS Payloads', icon: Code2 },
      { id: 'cheatsheets-sqli', label: 'SQL Injection', icon: Database },
      { id: 'cheatsheets-xsstrike', label: 'XSStrike Scanner', icon: Zap }
    ]
  },
  {
    id: 'reports', label: 'Reporting', icon: FileText,
    children: [
      { id: 'reports', label: 'Reports', icon: FileOutput },
      { id: 'reports-templates', label: 'Templates', icon: LayoutTemplate },
      { id: 'reports-history', label: 'Export History', icon: ClockArrowUp }
    ]
  },
  {
    id: 'settings', label: 'Settings', icon: Settings,
    children: [
      { id: 'settings', label: 'General', icon: Settings },
      { id: 'settings-network', label: 'Network', icon: Wifi },
      { id: 'settings-proxy', label: 'Proxy', icon: Shield },
      { id: 'settings-browser', label: 'Browser', icon: Globe },
      { id: 'settings-certs', label: 'Certificates', icon: Fingerprint },
      { id: 'settings-scanner', label: 'Scanner', icon: Scan },
      { id: 'settings-intruder', label: 'Intruder', icon: Zap },
      { id: 'settings-storage', label: 'Storage', icon: Database },
      { id: 'settings-extensions', label: 'Extensions', icon: Package },
      { id: 'settings-privacy', label: 'Privacy', icon: EyeOff },
      { id: 'settings-updates', label: 'Updates', icon: Download },
      { id: 'settings-shortcuts', label: 'Shortcuts', icon: Keyboard },
      { id: 'settings-ai', label: 'AI Configuration', icon: BrainCircuit }
    ]
  }
]

export function Sidebar() {
  const { currentView, setCurrentView, sidebarCollapsed, toggleSidebar } = useAppStore()
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(['dashboard', 'ai-assistant', 'proxy', 'repeater'])
  )

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const isActive = (id: NavSection) => currentView === id

  const isParentActive = (item: NavItem) =>
    item.children?.some((child) => currentView === child.id) ?? currentView === item.id

  return (
    <div
      className={cn(
        'flex flex-col bg-surface-1 border-r border-border h-full transition-all duration-200',
        sidebarCollapsed ? 'w-14' : 'w-56'
      )}
    >
      {/* Logo */}
      <div className="flex items-center h-12 px-3 border-b border-border gap-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 via-purple-600 to-rose-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-purple-500/20">
          <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5">
            <polygon points="14,2 25,8 25,20 14,26 3,20 3,8" fill="none" stroke="white" strokeWidth="1.5" opacity="0.9"/>
            <rect x="8" y="9" width="2.5" height="10" rx="0.5" fill="white"/>
            <rect x="17.5" y="9" width="2.5" height="10" rx="0.5" fill="white"/>
            <rect x="8" y="13" width="12" height="2.5" rx="0.5" fill="white"/>
          </svg>
        </div>
        {!sidebarCollapsed && (
          <span className="font-bold text-sm tracking-wide text-text-primary bg-gradient-to-r from-cyan-400 via-purple-400 to-rose-400 bg-clip-text text-transparent">HexForge</span>
        )}
        <button
          onClick={toggleSidebar}
          className="ml-auto p-1 rounded hover:bg-surface-2 text-text-muted hover:text-text-secondary"
        >
          {sidebarCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2 px-1.5">
        {navStructure.map((section) => (
          <div key={section.id} className="mb-0.5">
            <button
              onClick={() => {
                if (sidebarCollapsed) {
                  setCurrentView(section.id)
                } else if (section.children) {
                  toggleSection(section.id)
                } else {
                  setCurrentView(section.id)
                }
              }}
              className={cn(
                'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors',
                isParentActive(section)
                  ? 'text-accent bg-accent-muted'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              )}
            >
              <section.icon size={16} className="flex-shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left truncate">{section.label}</span>
                  {section.children && (
                    expandedSections.has(section.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />
                  )}
                </>
              )}
            </button>

            {!sidebarCollapsed && section.children && expandedSections.has(section.id) && (
              <div className="ml-4 mt-0.5 space-y-0.5">
                {section.children.map((child) => (
                  <button
                    key={child.id}
                    onClick={() => setCurrentView(child.id)}
                    className={cn(
                      'w-full flex items-center gap-2 px-2 py-1 rounded-md text-xs transition-colors',
                      isActive(child.id)
                        ? 'text-accent bg-accent-muted font-medium'
                        : 'text-text-muted hover:text-text-secondary hover:bg-surface-2'
                    )}
                  >
                    <child.icon size={13} className="flex-shrink-0" />
                    <span className="truncate">{child.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
    </div>
  )
}
