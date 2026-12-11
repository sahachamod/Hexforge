import React from 'react'
import { Construction } from 'lucide-react'
import type { NavSection } from '../../stores/app-store'

const PAGE_INFO: Partial<Record<NavSection, { title: string; desc: string; phase: string }>> = {
  'dashboard-activity': { title: 'Live Activity', desc: 'Real-time view of proxy traffic and running tasks', phase: 'Phase 3' },
  'dashboard-tasks': { title: 'Running Tasks', desc: 'Monitor and manage active scans, crawls, and attacks', phase: 'Phase 5' },
  'target': { title: 'Target', desc: 'Manage assessment targets and discovered hosts', phase: 'Phase 3' },
  'target-sitemap': { title: 'Site Map', desc: 'Hierarchical view of discovered site structure', phase: 'Phase 3' },
  'target-scope': { title: 'Scope', desc: 'Configure include/exclude rules for testing scope', phase: 'Phase 1' },
  'target-endpoints': { title: 'Endpoints', desc: 'Discovered API endpoints and URL patterns', phase: 'Phase 3' },
  'target-params': { title: 'Parameters', desc: 'Discovered parameters across endpoints', phase: 'Phase 3' },
  'target-tech': { title: 'Technologies', desc: 'Fingerprinted technologies and frameworks', phase: 'Phase 3' },
  'proxy-websocket': { title: 'WebSocket History', desc: 'WebSocket connection and message history', phase: 'Phase 6' },
  'proxy-rules': { title: 'Proxy Rules', desc: 'Match and replace rules for request/response modification', phase: 'Phase 2' },
  'proxy-certs': { title: 'TLS Certificates', desc: 'Manage CA and host certificates for HTTPS interception', phase: 'Phase 2' },
  'proxy-settings': { title: 'Proxy Settings', desc: 'Configure proxy listener, upstream proxy, and timeouts', phase: 'Phase 2' },
  'browser': { title: 'HexForge Browser', desc: 'Integrated browser with proxy support', phase: 'Phase 3' },
  'browser-profiles': { title: 'Browser Profiles', desc: 'Manage isolated browser profiles', phase: 'Phase 3' },
  'browser-config': { title: 'Browser Configuration', desc: 'Configure browser behavior and proxy settings', phase: 'Phase 3' },
  'browser-certs': { title: 'Certificate Status', desc: 'View CA certificate trust status', phase: 'Phase 3' },
  'crawler': { title: 'Crawler', desc: 'Automated site crawling and endpoint discovery', phase: 'Phase 5' },
  'api-tester': { title: 'API Tester', desc: 'REST and GraphQL API testing workbench', phase: 'Phase 6' },
  'auth-tester': { title: 'Authentication Tester', desc: 'Test authentication mechanisms and session handling', phase: 'Phase 6' },
  'ws-tester': { title: 'WebSocket Tester', desc: 'Manual WebSocket testing and inspection', phase: 'Phase 6' },
  'sequencer': { title: 'Sequencer', desc: 'Statistical token randomness analysis', phase: 'Phase 6' },
  'inspector': { title: 'Inspector', desc: 'Structured HTTP request/response inspector', phase: 'Phase 3' },
  'logger': { title: 'Logger', desc: 'Application traffic log and audit trail', phase: 'Phase 4' },
  'organizer': { title: 'Organizer', desc: 'Save and organize requests, findings, and evidence', phase: 'Phase 4' },
  'search': { title: 'Search', desc: 'Full-text search across all project data', phase: 'Phase 4' },
  'dom-analysis': { title: 'DOM Analysis', desc: 'Client-side security analysis tools', phase: 'Phase 6' },
  'clickjacking': { title: 'Clickjacking Tester', desc: 'Test for UI redressing vulnerabilities', phase: 'Phase 6' },
  'findings-verified': { title: 'Verified Findings', desc: 'Confirmed vulnerability findings', phase: 'Phase 5' },
  'findings-review': { title: 'Needs Review', desc: 'Findings pending manual verification', phase: 'Phase 5' },
  'findings-false-positive': { title: 'False Positives', desc: 'Dismissed findings marked as false positives', phase: 'Phase 5' },
  'findings-accepted': { title: 'Accepted Risks', desc: 'Known issues accepted as business risks', phase: 'Phase 5' },
  'findings-remediation': { title: 'Remediation', desc: 'Remediation tracking and verification', phase: 'Phase 5' },
  'research': { title: 'Research Cases', desc: 'Organize research and investigation workflows', phase: 'Phase 7' },
  'research-rules': { title: 'Custom Rules', desc: 'Create and manage custom scanner rules', phase: 'Phase 7' },
  'research-tests': { title: 'Test Cases', desc: 'Reusable security test case library', phase: 'Phase 7' },
  'research-extensions': { title: 'Extensions', desc: 'Manage installed extensions and plugins', phase: 'Phase 7' },
  'reports': { title: 'Reports', desc: 'Generate professional security assessment reports', phase: 'Phase 8' },
  'reports-templates': { title: 'Report Templates', desc: 'Customize report templates and branding', phase: 'Phase 8' },
  'reports-history': { title: 'Export History', desc: 'Previously generated reports and exports', phase: 'Phase 8' },
  'settings': { title: 'General Settings', desc: 'Application preferences and configuration', phase: 'Phase 1' },
  'settings-network': { title: 'Network Settings', desc: 'Network configuration and DNS settings', phase: 'Phase 2' },
  'settings-proxy': { title: 'Proxy Settings', desc: 'Default proxy configuration', phase: 'Phase 2' },
  'settings-browser': { title: 'Browser Settings', desc: 'Browser integration configuration', phase: 'Phase 3' },
  'settings-certs': { title: 'Certificate Settings', desc: 'TLS certificate management', phase: 'Phase 2' },
  'settings-scanner': { title: 'Scanner Settings', desc: 'Default scanner configuration', phase: 'Phase 5' },
  'settings-intruder': { title: 'Intruder Settings', desc: 'Default intruder configuration', phase: 'Phase 5' },
  'settings-storage': { title: 'Storage Settings', desc: 'Database and storage management', phase: 'Phase 1' },
  'settings-extensions': { title: 'Extension Settings', desc: 'Extension marketplace and management', phase: 'Phase 7' },
  'settings-privacy': { title: 'Privacy Settings', desc: 'Data handling and privacy configuration', phase: 'Phase 1' },
  'settings-updates': { title: 'Update Settings', desc: 'Application update preferences', phase: 'Phase 9' },
  'settings-shortcuts': { title: 'Keyboard Shortcuts', desc: 'Customize keyboard bindings', phase: 'Phase 1' }
}

export function PlaceholderPage({ view }: { view: NavSection }) {
  const info = PAGE_INFO[view] || { title: view, desc: 'This module is under development', phase: 'TBD' }

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-4">
          <Construction size={28} className="text-text-muted" />
        </div>
        <h1 className="text-lg font-bold text-text-primary mb-2">{info.title}</h1>
        <p className="text-sm text-text-secondary mb-4">{info.desc}</p>
        <span className="inline-block px-3 py-1 bg-surface-2 border border-border rounded-full text-2xs text-text-muted">
          Planned: {info.phase}
        </span>
      </div>
    </div>
  )
}
