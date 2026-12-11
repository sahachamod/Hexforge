import React from 'react'
import { useAppStore, type NavSection } from './stores/app-store'

import { Dashboard } from './components/pages/Dashboard'
import { ProxyIntercept } from './components/pages/ProxyIntercept'
import { HttpHistory } from './components/pages/HttpHistory'
import { Repeater } from './components/pages/Repeater'
import { Intruder } from './components/pages/Intruder'
import { Scanner } from './components/pages/Scanner'
import { Decoder } from './components/pages/Decoder'
import { Comparer } from './components/pages/Comparer'
import { Findings } from './components/pages/Findings'
import { SettingsGeneral } from './components/pages/SettingsGeneral'
import { SettingsProxy } from './components/pages/SettingsProxy'
import { TargetScope } from './components/pages/TargetScope'
import { SiteMap } from './components/pages/SiteMap'
import { Logger } from './components/pages/Logger'
import { Organizer } from './components/pages/Organizer'
import { SearchPage } from './components/pages/SearchPage'
import { ApiTester } from './components/pages/ApiTester'
import { WebSocketTester } from './components/pages/WebSocketTester'
import { Sequencer } from './components/pages/Sequencer'
import { DomAnalysis } from './components/pages/DomAnalysis'
import { Clickjacking } from './components/pages/Clickjacking'
import { Reports } from './components/pages/Reports'
import { Extensions } from './components/pages/Extensions'
import { CheatSheets } from './components/pages/CheatSheets'
import { MatchReplace } from './components/pages/MatchReplace'
import { Collaborator } from './components/pages/Collaborator'
import { SessionAnalyzer } from './components/pages/SessionAnalyzer'
import { PlaceholderPage } from './components/pages/PlaceholderPage'
import { AIChatPage } from './components/pages/AIChatPage'
import { AutoPentest } from './components/pages/AutoPentest'
import { ProxyChaining } from './components/pages/ProxyChaining'
import { GraphQLEditor } from './components/pages/GraphQLEditor'
import { ResponseRenderer } from './components/pages/ResponseRenderer'
import { MacroEditor } from './components/pages/MacroEditor'
import { AuthTokenHandler } from './components/pages/AuthTokenHandler'
import { PluginManager } from './components/pages/PluginManager'
import { FilterScript } from './components/pages/FilterScript'

const PAGE_MAP: Partial<Record<NavSection, React.ComponentType<any>>> = {
  'dashboard': Dashboard,
  'dashboard-activity': Dashboard,
  'dashboard-tasks': Dashboard,

  'ai-assistant': AIChatPage,
  'ai-auto-scan': AutoPentest,
  'ai-analyzer': AIChatPage,

  'target': TargetScope,
  'target-sitemap': SiteMap,
  'target-scope': TargetScope,
  'target-endpoints': SiteMap,
  'target-params': SiteMap,

  'proxy': ProxyIntercept,
  'proxy-intercept': ProxyIntercept,
  'proxy-history': HttpHistory,
  'proxy-settings': SettingsProxy,
  'proxy-certs': SettingsProxy,

  'repeater': Repeater,
  'intruder': Intruder,
  'scanner': Scanner,
  'api-tester': ApiTester,
  'ws-tester': WebSocketTester,
  'auth-tester': ApiTester,
  'graphql-editor': GraphQLEditor,
  'response-renderer': ResponseRenderer,
  'macro-editor': MacroEditor,
  'auth-tokens': AuthTokenHandler,
  'proxy-chaining': ProxyChaining,
  'filter-script': FilterScript,
  'plugin-manager': PluginManager,

  'decoder': Decoder,
  'comparer': Comparer,
  'sequencer': Sequencer,
  'logger': Logger,
  'organizer': Organizer,
  'search': SearchPage,
  'dom-analysis': DomAnalysis,
  'clickjacking': Clickjacking,
  'match-replace': MatchReplace,
  'collaborator': Collaborator,
  'session-analyzer': SessionAnalyzer,

  'findings': Findings,
  'findings-verified': Findings,
  'findings-review': Findings,
  'findings-false-positive': Findings,
  'findings-accepted': Findings,
  'findings-remediation': Findings,

  'reports': Reports,
  'reports-generate': Reports,
  'reports-templates': Reports,
  'reports-export': Reports,

  'cheatsheets': CheatSheets,
  'cheatsheets-xss': CheatSheets,
  'cheatsheets-sqli': CheatSheets,
  'cheatsheets-xsstrike': CheatSheets,

  'extensions': Extensions,
  'extensions-installed': Extensions,
  'extensions-store': Extensions,

  'settings': SettingsGeneral,
  'settings-proxy': SettingsProxy,
  'settings-certs': SettingsProxy,
  'settings-storage': SettingsGeneral,
  'settings-privacy': SettingsGeneral,
  'settings-shortcuts': SettingsGeneral,
  'settings-ai': SettingsGeneral,
}

export function CurrentPage() {
  const currentView = useAppStore((s) => s.currentView)
  const Component = PAGE_MAP[currentView]
  if (Component) return <Component />
  return <PlaceholderPage view={currentView} />
}
