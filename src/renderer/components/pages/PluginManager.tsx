import React, { useState, useMemo } from 'react'
import {
  Store, Download, Package, Settings, Search, Star, StarHalf,
  ToggleLeft, ToggleRight, Trash2, Settings2, Plus, FileCode,
  ArrowLeft, Shield, Zap, Key, Wrench, FileText, Radar,
  CheckCircle2, XCircle, Upload, Eye, Clock, User, Tag,
  ChevronDown, Code2, Copy, Check, ExternalLink, RefreshCw
} from 'lucide-react'
import { cn } from '../../lib/utils'

type Tab = 'marketplace' | 'installed' | 'my-plugins' | 'settings'
type Category = 'all' | 'scanner' | 'payload' | 'auth' | 'utility' | 'reporting' | 'info-gathering'
type PluginTemplate = 'scanner-rule' | 'traffic-modifier' | 'payload-generator' | 'custom-tab'

interface Plugin {
  id: string
  name: string
  author: string
  description: string
  longDescription: string
  version: string
  rating: number
  downloads: number
  category: Category
  tags: string[]
  icon: React.ElementType
  changelog: string[]
  installed?: boolean
  active?: boolean
}

const CATEGORIES: { key: Category; label: string; icon: React.ElementType }[] = [
  { key: 'all', label: 'All', icon: Store },
  { key: 'scanner', label: 'Scanner', icon: Radar },
  { key: 'payload', label: 'Payload', icon: Zap },
  { key: 'auth', label: 'Auth', icon: Key },
  { key: 'utility', label: 'Utility', icon: Wrench },
  { key: 'reporting', label: 'Reporting', icon: FileText },
  { key: 'info-gathering', label: 'Info Gathering', icon: Search },
]

const SAMPLE_PLUGINS: Plugin[] = [
  { id: 'jwt-attacker', name: 'JWT Attacker', author: 'PortSwigger', description: 'Test and exploit JSON Web Tokens. Supports signature bypass, key confusion, and brute force attacks.', longDescription: 'A comprehensive JWT security testing tool that enables you to intercept, decode, and manipulate JSON Web Tokens. Features include: algorithm confusion attacks (none, HS256→RS256), signature stripping, key brute-forcing, claim tampering, JWK injection, and kid header path traversal. Integrates with Repeater for manual testing and Scanner for automated detection.', version: '2.4.1', rating: 4.8, downloads: 125400, category: 'auth', tags: ['JWT', 'Auth', 'Token'], icon: Key, changelog: ['v2.4.1 - Fixed RS256 key parsing', 'v2.4.0 - Added JWK Set URL injection', 'v2.3.0 - Kid header attacks'] },
  { id: 'autorize', name: 'Autorize', author: 'Barak Tawily', description: 'Automatic authorization enforcement detection for web applications.', longDescription: 'Autorize automates authorization testing by replaying requests with different user sessions. Configure a low-privilege session cookie, and Autorize replays every request the high-privilege user makes, flagging where authorization is not properly enforced. Supports custom headers, regex-based enforcement detection, and scope filtering.', version: '1.8.0', rating: 4.7, downloads: 98300, category: 'auth', tags: ['IDOR', 'AuthZ', 'Access Control'], icon: Shield, changelog: ['v1.8.0 - Multi-session support', 'v1.7.5 - Custom header injection', 'v1.7.0 - Scope filtering'] },
  { id: 'param-miner', name: 'Param Miner', author: 'James Kettle', description: 'Discover hidden, unlinked parameters in web applications.', longDescription: 'Param Miner identifies hidden or unlinked parameters by intelligently guessing parameter names and observing differential responses. Uses techniques like cache-busting, response diffing, and header injection to discover web cache poisoning vectors, hidden debug parameters, and unlinked functionality.', version: '1.5.2', rating: 4.9, downloads: 156000, category: 'info-gathering', tags: ['Parameters', 'Cache Poisoning', 'Discovery'], icon: Search, changelog: ['v1.5.2 - Improved cache poisoning detection', 'v1.5.0 - Header parameter guessing', 'v1.4.0 - JSON body parameter mining'] },
  { id: 'cors-scanner', name: 'CORS Scanner', author: 'CyberSec Labs', description: 'Detect CORS misconfigurations and exploitable cross-origin policies.', longDescription: 'Automatically tests CORS configurations by injecting various Origin headers and analyzing Access-Control-Allow-Origin responses. Detects null origin bypass, subdomain wildcards, reflected origins, pre-flight bypass, and credential exposure. Generates PoC HTML for confirmed issues.', version: '1.2.0', rating: 4.5, downloads: 67200, category: 'scanner', tags: ['CORS', 'Cross-Origin', 'Headers'], icon: Radar, changelog: ['v1.2.0 - Pre-flight bypass tests', 'v1.1.0 - PoC generator', 'v1.0.0 - Initial release'] },
  { id: 'turbo-intruder', name: 'Turbo Intruder', author: 'James Kettle', description: 'High-speed HTTP fuzzer for race conditions, smuggling & brute force.', longDescription: 'Turbo Intruder uses HTTP pipelining and connection pooling to send requests at extreme speeds. Write Python scripts to define custom attack logic. Ideal for race condition testing, password brute-forcing, request smuggling, and any scenario requiring precise timing or high throughput.', version: '1.3.1', rating: 4.6, downloads: 89700, category: 'payload', tags: ['Fuzzing', 'Race Condition', 'Speed'], icon: Zap, changelog: ['v1.3.1 - HTTP/2 single-packet attack', 'v1.3.0 - Improved race condition templates', 'v1.2.0 - Connection pooling'] },
  { id: 'js-link-finder', name: 'JS Link Finder', author: 'InitRoot', description: 'Extract endpoints, paths, and secrets from JavaScript files.', longDescription: 'Passively analyzes JavaScript files to extract API endpoints, relative paths, secrets (API keys, tokens), and interesting strings. Automatically processes all JS loaded through the proxy, with manual analysis available for specific files. Supports regex customization for secret patterns.', version: '2.1.0', rating: 4.4, downloads: 73500, category: 'info-gathering', tags: ['JavaScript', 'Endpoints', 'Secrets'], icon: Code2, changelog: ['v2.1.0 - Secret pattern matching', 'v2.0.0 - Auto-analysis mode', 'v1.5.0 - Custom regex rules'] },
  { id: 'waf-bypass', name: 'WAF Bypass', author: 'HexForge Community', description: 'Automated WAF detection, fingerprinting, and bypass payload generation.', longDescription: 'Detects and fingerprints Web Application Firewalls, then generates targeted bypass payloads. Supports Cloudflare, AWS WAF, Akamai, Imperva, ModSecurity, F5, Barracuda and more. Includes encoding mutations, case alternation, comment insertion, and chunked transfer encoding techniques.', version: '3.0.0', rating: 4.7, downloads: 112000, category: 'payload', tags: ['WAF', 'Bypass', 'Evasion'], icon: Shield, changelog: ['v3.0.0 - Cloudflare v2 bypass', 'v2.5.0 - Chunked TE evasion', 'v2.0.0 - Multi-WAF support'] },
  { id: 'ad-scanner', name: 'Active Directory Scanner', author: 'SecureOps', description: 'Enumerate and test Active Directory environments via web interfaces.', longDescription: 'Tests web applications that interface with Active Directory for LDAP injection, Kerberos delegation abuse, password spraying through login forms, and NTLM relay via web endpoints. Integrates with AD enumeration data to map attack paths from web to domain compromise.', version: '1.1.0', rating: 4.3, downloads: 45600, category: 'scanner', tags: ['AD', 'LDAP', 'Kerberos'], icon: Radar, changelog: ['v1.1.0 - LDAP injection tests', 'v1.0.5 - Password spray throttling', 'v1.0.0 - Initial release'] },
  { id: 'api-key-finder', name: 'API Key Finder', author: 'BugBountyTools', description: 'Scan traffic for exposed API keys, tokens, and credentials.', longDescription: 'Passively monitors all proxy traffic for exposed secrets including: AWS keys, Google API keys, Stripe tokens, GitHub tokens, Slack webhooks, Firebase configs, private keys, and 100+ custom patterns. Validates discovered keys against their respective APIs to confirm they are active.', version: '2.3.0', rating: 4.6, downloads: 84100, category: 'info-gathering', tags: ['API Keys', 'Secrets', 'Credentials'], icon: Key, changelog: ['v2.3.0 - Key validation engine', 'v2.2.0 - 50 new patterns', 'v2.0.0 - Real-time monitoring'] },
  { id: 'retire-js', name: 'Retire.js', author: 'Erlend Oftedal', description: 'Detect vulnerable JavaScript libraries in web applications.', longDescription: 'Automatically identifies JavaScript libraries used by web applications and cross-references them against a vulnerability database. Detects jQuery, Angular, React, Lodash, Bootstrap and 500+ libraries. Reports known CVEs with severity ratings and links to advisories.', version: '4.1.0', rating: 4.5, downloads: 134000, category: 'scanner', tags: ['JavaScript', 'CVE', 'Libraries'], icon: FileCode, changelog: ['v4.1.0 - Updated vuln database', 'v4.0.0 - SRI hash checking', 'v3.5.0 - NPM package scanning'] },
  { id: 'sqlmap-integration', name: 'SQLMap Integration', author: 'HexForge Team', description: 'Send requests directly from HexForge to SQLMap for automated SQL injection testing.', longDescription: 'Right-click any request to send it to SQLMap with a single click. Automatically configures SQLMap with the request details, cookies, and headers. View SQLMap output in real-time within HexForge. Supports custom SQLMap arguments, tamper scripts, and all injection techniques.', version: '1.0.0', rating: 4.8, downloads: 67800, category: 'utility', tags: ['SQLi', 'Automation', 'Integration'], icon: Wrench, changelog: ['v1.0.0 - Initial release with streaming output', 'v0.9.0 - Custom tamper script support', 'v0.8.0 - Beta release'] },
  { id: 'nuclei-templates', name: 'Nuclei Templates', author: 'ProjectDiscovery', description: 'Run Nuclei vulnerability templates directly from HexForge.', longDescription: 'Integrates the Nuclei vulnerability scanner with HexForge, allowing you to run community and custom templates against targets discovered through the proxy. Includes 5000+ templates covering CVEs, misconfigurations, exposures, and default credentials. Auto-updates template repository.', version: '3.2.0', rating: 4.9, downloads: 178000, category: 'scanner', tags: ['Nuclei', 'Templates', 'CVE'], icon: Radar, changelog: ['v3.2.0 - Template hot-reload', 'v3.1.0 - Custom template editor', 'v3.0.0 - Nuclei v3 engine'] },
]

const TEMPLATES: { key: PluginTemplate; label: string; desc: string; code: string }[] = [
  {
    key: 'scanner-rule',
    label: 'Scanner Rule',
    desc: 'Passive or active scanner check',
    code: `// HexForge Scanner Rule Plugin
export default {
  name: 'My Scanner Rule',
  type: 'passive', // 'passive' | 'active'

  // Called for each request/response pair
  analyze(request, response) {
    const issues = [];

    // Example: check for missing security header
    if (!response.headers['x-content-type-options']) {
      issues.push({
        severity: 'medium',
        title: 'Missing X-Content-Type-Options',
        detail: 'The response does not include the X-Content-Type-Options header.',
        endpoint: request.url,
        remediation: 'Add X-Content-Type-Options: nosniff header.'
      });
    }

    return issues;
  }
};`
  },
  {
    key: 'traffic-modifier',
    label: 'Traffic Modifier',
    desc: 'Modify requests/responses in-flight',
    code: `// HexForge Traffic Modifier Plugin
export default {
  name: 'My Traffic Modifier',
  scope: '*', // URL pattern to match

  // Modify outgoing requests
  onRequest(request) {
    // Add custom header
    request.headers['X-Custom-Header'] = 'omega-test';

    // Modify body
    if (request.body && request.contentType === 'application/json') {
      const json = JSON.parse(request.body);
      json._debug = true;
      request.body = JSON.stringify(json);
    }

    return request;
  },

  // Modify incoming responses
  onResponse(response) {
    // Remove security headers for testing
    delete response.headers['content-security-policy'];
    return response;
  }
};`
  },
  {
    key: 'payload-generator',
    label: 'Payload Generator',
    desc: 'Custom payloads for Intruder',
    code: `// HexForge Payload Generator Plugin
export default {
  name: 'My Payload Generator',
  description: 'Generate custom payloads for fuzzing',

  // Return array of payloads
  generate(options) {
    const payloads = [];
    const base = options.baseValue || 'test';

    // URL encoding variations
    payloads.push(encodeURIComponent(base));
    payloads.push(base.split('').map(c =>
      '%' + c.charCodeAt(0).toString(16)).join(''));

    // Case variations
    payloads.push(base.toUpperCase());
    payloads.push(base.toLowerCase());

    // Add null bytes, truncation
    payloads.push(base + '%00');
    payloads.push(base + '\\x00');

    return payloads;
  }
};`
  },
  {
    key: 'custom-tab',
    label: 'Custom Tab',
    desc: 'Add a new tab to HexForge',
    code: `// HexForge Custom Tab Plugin
export default {
  name: 'My Custom Tab',
  tabLabel: 'My Tool',
  icon: 'wrench',

  // Render the tab content (React component)
  render({ requests, findings, utils }) {
    return {
      type: 'panel',
      children: [
        { type: 'heading', text: 'My Custom Tool' },
        { type: 'input', label: 'Target URL', id: 'target' },
        { type: 'button', label: 'Run', onClick: 'onRun' },
        { type: 'output', id: 'results' }
      ]
    };
  },

  // Event handlers
  handlers: {
    async onRun({ getInput, setOutput }) {
      const target = getInput('target');
      setOutput('results', 'Scanning ' + target + '...');
      // Plugin logic here
    }
  }
};`
  },
]

function Stars({ rating }: { rating: number }) {
  const full = Math.floor(rating)
  const half = rating % 1 >= 0.5
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: full }).map((_, i) => <Star key={i} size={10} className="fill-yellow-400 text-yellow-400" />)}
      {half && <StarHalf size={10} className="fill-yellow-400 text-yellow-400" />}
      <span className="text-2xs text-text-muted ml-1">{rating}</span>
    </div>
  )
}

function formatDownloads(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k'
  return String(n)
}

export function PluginManager() {
  const [tab, setTab] = useState<Tab>('marketplace')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<Category>('all')
  const [detailPlugin, setDetailPlugin] = useState<Plugin | null>(null)
  const [installed, setInstalled] = useState<Record<string, { active: boolean }>>({
    'retire-js': { active: true },
    'js-link-finder': { active: true },
    'api-key-finder': { active: false },
  })

  // My plugins state
  const [showNewPlugin, setShowNewPlugin] = useState(false)
  const [newPluginName, setNewPluginName] = useState('')
  const [newPluginDesc, setNewPluginDesc] = useState('')
  const [newPluginVersion, setNewPluginVersion] = useState('1.0.0')
  const [newPluginAuthor, setNewPluginAuthor] = useState('')
  const [newPluginTemplate, setNewPluginTemplate] = useState<PluginTemplate>('scanner-rule')
  const [newPluginCode, setNewPluginCode] = useState(TEMPLATES[0].code)
  const [codeCopied, setCodeCopied] = useState(false)

  // Settings state
  const [pluginDir, setPluginDir] = useState('~/.omega/plugins')
  const [autoUpdate, setAutoUpdate] = useState(true)
  const [allowUnsigned, setAllowUnsigned] = useState(false)

  const filteredPlugins = useMemo(() => {
    return SAMPLE_PLUGINS.filter(p => {
      if (category !== 'all' && p.category !== category) return false
      if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.description.toLowerCase().includes(search.toLowerCase()) && !p.tags.some(t => t.toLowerCase().includes(search.toLowerCase()))) return false
      return true
    })
  }, [search, category])

  const installedPlugins = SAMPLE_PLUGINS.filter(p => p.id in installed)

  const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'marketplace', label: 'Marketplace', icon: Store },
    { key: 'installed', label: `Installed (${installedPlugins.length})`, icon: Download },
    { key: 'my-plugins', label: 'My Plugins', icon: Code2 },
    { key: 'settings', label: 'Settings', icon: Settings },
  ]

  if (detailPlugin) {
    const isInstalled = detailPlugin.id in installed
    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4 py-3">
          <button onClick={() => setDetailPlugin(null)} className="flex items-center gap-2 text-sm text-text-muted hover:text-text-primary transition-colors">
            <ArrowLeft size={16} /> Back to {tab === 'installed' ? 'Installed' : 'Marketplace'}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-start gap-4 mb-6">
              <div className="w-14 h-14 rounded-xl bg-accent/10 flex items-center justify-center flex-shrink-0">
                <detailPlugin.icon size={28} className="text-accent" />
              </div>
              <div className="flex-1">
                <h1 className="text-xl font-bold text-text-primary">{detailPlugin.name}</h1>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-text-muted flex items-center gap-1"><User size={10} /> {detailPlugin.author}</span>
                  <span className="text-xs text-text-muted">v{detailPlugin.version}</span>
                  <Stars rating={detailPlugin.rating} />
                  <span className="text-xs text-text-muted flex items-center gap-1"><Download size={10} /> {formatDownloads(detailPlugin.downloads)}</span>
                </div>
              </div>
              <button
                onClick={() => {
                  if (isInstalled) {
                    const next = { ...installed }; delete next[detailPlugin.id]; setInstalled(next)
                  } else {
                    setInstalled({ ...installed, [detailPlugin.id]: { active: true } })
                  }
                }}
                className={cn(
                  'px-5 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  isInstalled ? 'bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20' : 'bg-accent hover:bg-accent-hover text-white'
                )}
              >
                {isInstalled ? 'Uninstall' : 'Install'}
              </button>
            </div>

            <div className="flex gap-1.5 mb-6">
              {detailPlugin.tags.map(t => (
                <span key={t} className="px-2 py-0.5 bg-surface-2 border border-border rounded-full text-2xs text-text-muted">{t}</span>
              ))}
            </div>

            <div className="space-y-6">
              <div>
                <h2 className="text-sm font-semibold text-text-primary mb-2">Description</h2>
                <p className="text-sm text-text-secondary leading-relaxed">{detailPlugin.longDescription}</p>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-text-primary mb-2">Screenshots</h2>
                <div className="grid grid-cols-3 gap-3">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="aspect-video bg-surface-2 border border-border rounded-lg flex items-center justify-center text-text-muted text-xs">
                      <Eye size={16} className="mr-1.5 opacity-30" /> Preview {i}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-text-primary mb-2">Changelog</h2>
                <div className="space-y-1.5">
                  {detailPlugin.changelog.map((entry, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-text-secondary">
                      <Clock size={10} className="text-text-muted flex-shrink-0" /> {entry}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-text-primary mb-2">Reviews</h2>
                <div className="space-y-3">
                  {[
                    { user: 'sec_researcher', stars: 5, text: 'Essential for any pentester. Works flawlessly.' },
                    { user: 'bugbounty_pro', stars: 4, text: 'Great tool, would love to see more templates.' },
                  ].map((r, i) => (
                    <div key={i} className="bg-surface-1 border border-border rounded-lg p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-text-primary">{r.user}</span>
                        <Stars rating={r.stars} />
                      </div>
                      <p className="text-xs text-text-secondary">{r.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Tabs */}
      <div className="flex-shrink-0 border-b border-border bg-surface-1 px-4">
        <div className="flex gap-1">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'flex items-center gap-2 px-4 py-3 text-xs font-medium border-b-2 transition-colors',
                tab === t.key ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text-secondary'
              )}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Marketplace */}
      {tab === 'marketplace' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-shrink-0 px-4 py-3 border-b border-border bg-surface-0 flex items-center gap-3">
            <div className="flex-1 flex items-center bg-surface-1 border border-border rounded-lg overflow-hidden focus-within:border-accent transition-colors">
              <span className="pl-3 text-text-muted"><Search size={14} /></span>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search plugins..."
                className="flex-1 px-3 py-2 bg-transparent text-sm text-text-primary placeholder-text-muted focus:outline-none"
              />
            </div>
            <div className="flex gap-1">
              {CATEGORIES.map(c => (
                <button
                  key={c.key}
                  onClick={() => setCategory(c.key)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-2xs font-medium transition-all border',
                    category === c.key ? 'bg-accent/10 text-accent border-accent/30' : 'bg-surface-1 text-text-muted border-transparent hover:border-border'
                  )}
                >
                  <c.icon size={10} /> {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredPlugins.map(p => {
                const isInstalled = p.id in installed
                return (
                  <div
                    key={p.id}
                    className="bg-surface-1 border border-border rounded-xl p-4 hover:border-accent/30 transition-colors cursor-pointer group"
                    onClick={() => setDetailPlugin(p)}
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0 group-hover:bg-accent/15 transition-colors">
                        <p.icon size={20} className="text-accent" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-text-primary truncate">{p.name}</h3>
                          {isInstalled && <CheckCircle2 size={12} className="text-green-400 flex-shrink-0" />}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-2xs text-text-muted">{p.author}</span>
                          <span className="text-2xs text-text-muted">v{p.version}</span>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-text-secondary mb-3 line-clamp-2">{p.description}</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Stars rating={p.rating} />
                        <span className="text-2xs text-text-muted flex items-center gap-1"><Download size={9} /> {formatDownloads(p.downloads)}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          if (isInstalled) {
                            const next = { ...installed }; delete next[p.id]; setInstalled(next)
                          } else {
                            setInstalled({ ...installed, [p.id]: { active: true } })
                          }
                        }}
                        className={cn(
                          'px-3 py-1 rounded-md text-2xs font-medium transition-colors',
                          isInstalled ? 'bg-green-500/10 text-green-400' : 'bg-accent/10 text-accent hover:bg-accent/20'
                        )}
                      >
                        {isInstalled ? 'Installed' : 'Install'}
                      </button>
                    </div>
                    <div className="flex gap-1 mt-2.5">
                      {p.tags.map(t => (
                        <span key={t} className="px-1.5 py-0.5 bg-surface-2 rounded text-[9px] text-text-muted">{t}</span>
                      ))}
                    </div>
                  </div>
                )
              })}
              {filteredPlugins.length === 0 && (
                <div className="col-span-full text-center py-12 text-text-muted text-sm">
                  No plugins found matching "{search}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Installed */}
      {tab === 'installed' && (
        <div className="flex-1 overflow-y-auto p-4">
          {installedPlugins.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-text-muted">
              <Package size={40} className="opacity-30" />
              <p className="text-sm">No plugins installed</p>
              <button onClick={() => setTab('marketplace')} className="text-xs text-accent hover:underline">Browse Marketplace</button>
            </div>
          ) : (
            <div className="space-y-2 max-w-3xl mx-auto">
              {installedPlugins.map(p => {
                const state = installed[p.id]
                return (
                  <div key={p.id} className="bg-surface-1 border border-border rounded-xl p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <p.icon size={20} className="text-accent" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-text-primary">{p.name}</h3>
                        <span className="text-2xs text-text-muted">v{p.version}</span>
                        <span className={cn('text-2xs px-1.5 py-0.5 rounded', state.active ? 'bg-green-500/10 text-green-400' : 'bg-surface-2 text-text-muted')}>
                          {state.active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted mt-0.5">{p.author}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setInstalled({ ...installed, [p.id]: { active: !state.active } })}
                        className="p-1.5 hover:bg-surface-2 rounded-lg transition-colors text-text-muted hover:text-text-secondary"
                        title={state.active ? 'Disable' : 'Enable'}
                      >
                        {state.active ? <ToggleRight size={20} className="text-green-400" /> : <ToggleLeft size={20} />}
                      </button>
                      <button
                        onClick={() => setDetailPlugin(p)}
                        className="p-1.5 hover:bg-surface-2 rounded-lg transition-colors text-text-muted hover:text-text-secondary"
                        title="Settings"
                      >
                        <Settings2 size={16} />
                      </button>
                      <button
                        onClick={() => { const next = { ...installed }; delete next[p.id]; setInstalled(next) }}
                        className="p-1.5 hover:bg-red-500/10 rounded-lg transition-colors text-text-muted hover:text-red-400"
                        title="Uninstall"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* My Plugins */}
      {tab === 'my-plugins' && (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto">
            {!showNewPlugin ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-text-primary">Your Plugins</h2>
                  <button
                    onClick={() => { setShowNewPlugin(true); setNewPluginCode(TEMPLATES[0].code) }}
                    className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors"
                  >
                    <Plus size={14} /> New Plugin
                  </button>
                </div>
                <div className="flex flex-col items-center justify-center py-16 gap-4 text-text-muted">
                  <Code2 size={40} className="opacity-30" />
                  <p className="text-sm">Create your first custom plugin</p>
                  <p className="text-xs text-text-muted max-w-md text-center">Write scanner rules, traffic modifiers, payload generators, or add custom tabs to HexForge</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button onClick={() => setShowNewPlugin(false)} className="flex items-center gap-2 text-sm text-text-muted hover:text-text-primary">
                    <ArrowLeft size={14} /> Back
                  </button>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setCodeCopied(true); navigator.clipboard.writeText(newPluginCode); setTimeout(() => setCodeCopied(false), 1500) }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-2 border border-border rounded-lg text-xs text-text-muted hover:text-text-secondary transition-colors"
                    >
                      {codeCopied ? <Check size={12} /> : <Copy size={12} />} Copy Code
                    </button>
                    <button className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-medium transition-colors">
                      <Upload size={12} /> Package & Export
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Plugin Name</label>
                      <input value={newPluginName} onChange={e => setNewPluginName(e.target.value)} placeholder="My Awesome Plugin" className="w-full px-3 py-2 bg-surface-1 border border-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                    </div>
                    <div>
                      <label className="text-2xs text-text-muted block mb-1">Description</label>
                      <input value={newPluginDesc} onChange={e => setNewPluginDesc(e.target.value)} placeholder="What does it do?" className="w-full px-3 py-2 bg-surface-1 border border-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                    </div>
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="text-2xs text-text-muted block mb-1">Version</label>
                        <input value={newPluginVersion} onChange={e => setNewPluginVersion(e.target.value)} className="w-full px-3 py-2 bg-surface-1 border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-accent" />
                      </div>
                      <div className="flex-1">
                        <label className="text-2xs text-text-muted block mb-1">Author</label>
                        <input value={newPluginAuthor} onChange={e => setNewPluginAuthor(e.target.value)} placeholder="Your name" className="w-full px-3 py-2 bg-surface-1 border border-border rounded-lg text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="text-2xs text-text-muted block mb-1">Template</label>
                    <div className="grid grid-cols-2 gap-2">
                      {TEMPLATES.map(t => (
                        <button
                          key={t.key}
                          onClick={() => { setNewPluginTemplate(t.key); setNewPluginCode(t.code) }}
                          className={cn(
                            'text-left p-2.5 rounded-lg border transition-all',
                            newPluginTemplate === t.key ? 'bg-accent/10 border-accent/30 text-accent' : 'bg-surface-1 border-border text-text-muted hover:border-accent/20'
                          )}
                        >
                          <div className="text-xs font-medium">{t.label}</div>
                          <div className="text-[9px] opacity-60">{t.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-2xs text-text-muted block mb-1">Plugin Code</label>
                  <textarea
                    value={newPluginCode}
                    onChange={e => setNewPluginCode(e.target.value)}
                    className="w-full h-80 px-4 py-3 bg-surface-0 border border-border rounded-xl text-xs font-mono text-text-secondary leading-5 focus:outline-none focus:border-accent resize-none"
                    spellCheck={false}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Settings */}
      {tab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto space-y-6">
            <h2 className="text-base font-bold text-text-primary">Plugin Settings</h2>

            <div className="bg-surface-1 border border-border rounded-xl p-5 space-y-5">
              <div>
                <label className="text-xs font-medium text-text-primary block mb-1.5">Plugin Directory</label>
                <div className="flex gap-2">
                  <input value={pluginDir} onChange={e => setPluginDir(e.target.value)} className="flex-1 px-3 py-2 bg-surface-0 border border-border rounded-lg text-sm font-mono text-text-secondary focus:outline-none focus:border-accent" />
                  <button className="px-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text-muted hover:text-text-secondary transition-colors">Browse</button>
                </div>
                <p className="text-2xs text-text-muted mt-1">Directory where plugins are stored</p>
              </div>

              <div className="flex items-center justify-between py-3 border-t border-border">
                <div>
                  <div className="text-xs font-medium text-text-primary">Auto-Update Plugins</div>
                  <div className="text-2xs text-text-muted">Automatically download plugin updates</div>
                </div>
                <button onClick={() => setAutoUpdate(!autoUpdate)} className="text-text-muted hover:text-text-secondary">
                  {autoUpdate ? <ToggleRight size={24} className="text-green-400" /> : <ToggleLeft size={24} />}
                </button>
              </div>

              <div className="flex items-center justify-between py-3 border-t border-border">
                <div>
                  <div className="text-xs font-medium text-text-primary">Allow Unsigned Plugins</div>
                  <div className="text-2xs text-text-muted">Load plugins that haven't been code-signed</div>
                </div>
                <button onClick={() => setAllowUnsigned(!allowUnsigned)} className="text-text-muted hover:text-text-secondary">
                  {allowUnsigned ? <ToggleRight size={24} className="text-orange-400" /> : <ToggleLeft size={24} />}
                </button>
              </div>

              <div className="py-3 border-t border-border">
                <div className="text-xs font-medium text-text-primary mb-1">Plugin API Version</div>
                <div className="text-sm text-text-secondary font-mono">HexForge Plugin SDK v1.0.0</div>
                <p className="text-2xs text-text-muted mt-1">Plugins must target this API version</p>
              </div>

              <div className="py-3 border-t border-border">
                <div className="text-xs font-medium text-text-primary mb-2">Maintenance</div>
                <div className="flex gap-2">
                  <button className="flex items-center gap-1.5 px-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text-muted hover:text-text-secondary transition-colors">
                    <RefreshCw size={12} /> Check for Updates
                  </button>
                  <button className="flex items-center gap-1.5 px-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text-muted hover:text-text-secondary transition-colors">
                    <Trash2 size={12} /> Clear Plugin Cache
                  </button>
                  <button className="flex items-center gap-1.5 px-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text-muted hover:text-text-secondary transition-colors">
                    <ExternalLink size={12} /> Plugin Docs
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
