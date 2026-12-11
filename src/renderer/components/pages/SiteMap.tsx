import React, { useState, useEffect, useCallback } from 'react'
import { ChevronDown, ChevronRight, Globe, Folder, FileText, Map, RefreshCw } from 'lucide-react'
import { cn } from '../../lib/utils'

interface TreeNode {
  name: string
  fullPath: string
  type: 'host' | 'directory' | 'endpoint'
  methods: string[]
  statuses: number[]
  contentType?: string
  requestCount: number
  children: TreeNode[]
  expanded?: boolean
}

interface HistoryItem {
  host: string
  path: string
  method: string
  url: string
  scheme: string
  responseStatusCode: number
  responseContentType: string | null
  requestHeaders: Record<string, string>
  responseHeaders: Record<string, string> | null
  requestBody: string | null
  responseBody: string | null
  timestamp: string
}

function buildTree(items: HistoryItem[]): TreeNode[] {
  const hostMap = new Map<string, Map<string, HistoryItem[]>>()

  for (const item of items) {
    const host = item.host || new URL(item.url).hostname
    if (!hostMap.has(host)) hostMap.set(host, new Map())
    const pathMap = hostMap.get(host)!
    const path = item.path || new URL(item.url).pathname
    if (!pathMap.has(path)) pathMap.set(path, [])
    pathMap.get(path)!.push(item)
  }

  const roots: TreeNode[] = []

  for (const [host, pathMap] of hostMap) {
    const hostNode: TreeNode = {
      name: host,
      fullPath: host,
      type: 'host',
      methods: [],
      statuses: [],
      requestCount: 0,
      children: [],
      expanded: true
    }

    const dirNodes = new Map<string, TreeNode>()

    for (const [path, pathItems] of pathMap) {
      const segments = path.split('/').filter(Boolean)
      let parent = hostNode

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i]
        const dirPath = '/' + segments.slice(0, i + 1).join('/')
        const isLast = i === segments.length - 1

        let node = dirNodes.get(host + dirPath)
        if (!node) {
          node = {
            name: seg,
            fullPath: dirPath,
            type: isLast ? 'endpoint' : 'directory',
            methods: [],
            statuses: [],
            requestCount: 0,
            children: [],
            expanded: i < 2
          }
          dirNodes.set(host + dirPath, node)
          parent.children.push(node)
        }

        if (isLast) {
          node.type = 'endpoint'
          node.requestCount += pathItems.length
          for (const item of pathItems) {
            if (!node.methods.includes(item.method)) node.methods.push(item.method)
            if (item.responseStatusCode && !node.statuses.includes(item.responseStatusCode)) node.statuses.push(item.responseStatusCode)
            if (item.responseContentType) node.contentType = item.responseContentType
          }
        }

        parent = node
      }

      if (segments.length === 0) {
        hostNode.requestCount += pathItems.length
        for (const item of pathItems) {
          if (!hostNode.methods.includes(item.method)) hostNode.methods.push(item.method)
          if (item.responseStatusCode && !hostNode.statuses.includes(item.responseStatusCode)) hostNode.statuses.push(item.responseStatusCode)
        }
      }
    }

    let totalReqs = 0
    const countReqs = (n: TreeNode): number => {
      let c = n.requestCount
      for (const ch of n.children) c += countReqs(ch)
      return c
    }
    totalReqs = countReqs(hostNode)
    hostNode.requestCount = totalReqs

    roots.push(hostNode)
  }

  return roots.sort((a, b) => b.requestCount - a.requestCount)
}

function TreeItem({ node, depth = 0, onSelect, selectedPath }: {
  node: TreeNode; depth?: number; onSelect: (n: TreeNode) => void; selectedPath: string | null
}) {
  const [expanded, setExpanded] = useState(node.expanded ?? false)
  const hasChildren = node.children.length > 0
  const Icon = node.type === 'host' ? Globe : node.type === 'directory' ? Folder : FileText
  const isSelected = selectedPath === node.fullPath

  const methodColor = (m: string) => {
    switch (m) {
      case 'GET': return 'text-green-400'
      case 'POST': return 'text-blue-400'
      case 'PUT': return 'text-orange-400'
      case 'DELETE': return 'text-red-400'
      case 'PATCH': return 'text-purple-400'
      default: return 'text-text-muted'
    }
  }

  return (
    <div>
      <div
        className={cn(
          'flex items-center gap-1 py-0.5 px-1 rounded cursor-pointer hover:bg-surface-2 text-xs',
          isSelected && 'bg-accent/10 text-accent',
          depth === 0 && 'font-medium'
        )}
        style={{ paddingLeft: `${depth * 16 + 4}px` }}
        onClick={() => { if (hasChildren) setExpanded(!expanded); onSelect(node) }}
      >
        {hasChildren ? (
          expanded ? <ChevronDown size={12} className="text-text-muted flex-shrink-0" /> : <ChevronRight size={12} className="text-text-muted flex-shrink-0" />
        ) : (
          <span className="w-3 flex-shrink-0" />
        )}
        <Icon size={13} className={cn('flex-shrink-0', node.type === 'host' ? 'text-accent' : 'text-text-muted')} />
        <span className="text-text-primary truncate">{node.name}</span>
        <span className="ml-auto flex items-center gap-1 flex-shrink-0">
          {node.methods.map(m => (
            <span key={m} className={cn('text-2xs font-mono font-bold', methodColor(m))}>{m}</span>
          ))}
          {node.requestCount > 0 && (
            <span className="text-2xs text-text-muted ml-1">({node.requestCount})</span>
          )}
        </span>
      </div>
      {expanded && hasChildren && node.children.map((child, i) => (
        <TreeItem key={`${child.name}-${i}`} node={child} depth={depth + 1} onSelect={onSelect} selectedPath={selectedPath} />
      ))}
    </div>
  )
}

export function SiteMap() {
  const [selectedNode, setSelectedNode] = useState<TreeNode | null>(null)
  const [treeData, setTreeData] = useState<TreeNode[]>([])
  const [loading, setLoading] = useState(false)
  const [totalRequests, setTotalRequests] = useState(0)

  const loadSiteMap = useCallback(async () => {
    setLoading(true)
    try {
      const res = await window.omega.history.list({ limit: 10000 })
      if (res.success && res.data) {
        const items = (Array.isArray(res.data) ? res.data : (res.data as any).items || (res.data as any).transactions || []) as HistoryItem[]
        setTotalRequests(items.length)
        setTreeData(buildTree(items))
      }
    } catch {}
    setLoading(false)
  }, [])

  useEffect(() => {
    loadSiteMap()
    const interval = setInterval(loadSiteMap, 10000)
    return () => clearInterval(interval)
  }, [loadSiteMap])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <Map size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Site Map</h1>
        <span className="text-2xs text-text-muted">{treeData.length} hosts, {totalRequests} requests</span>
        <div className="flex-1" />
        <button onClick={loadSiteMap} disabled={loading}
          className="flex items-center gap-1 px-2 py-1 text-text-muted hover:text-text-secondary text-xs">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>
      <div className="flex-1 flex overflow-hidden">
        <div className="w-80 border-r border-border overflow-y-auto p-2">
          {treeData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-text-muted p-8">
              <Map size={32} className="mb-3 opacity-30" />
              <p className="text-sm mb-1">No targets discovered</p>
              <p className="text-2xs text-center">Browse targets through the proxy or use the repeater to populate the site map</p>
            </div>
          ) : (
            treeData.map((node, i) => (
              <TreeItem key={i} node={node} onSelect={setSelectedNode} selectedPath={selectedNode?.fullPath || null} />
            ))
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {selectedNode ? (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-text-primary font-mono">{selectedNode.fullPath}</h2>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-text-muted">Type</span>
                  <div className="text-text-primary mt-0.5 capitalize">{selectedNode.type}</div>
                </div>
                <div>
                  <span className="text-text-muted">Requests</span>
                  <div className="text-text-primary mt-0.5">{selectedNode.requestCount}</div>
                </div>
                {selectedNode.methods.length > 0 && (
                  <div>
                    <span className="text-text-muted">Methods</span>
                    <div className="text-text-primary mt-0.5">{selectedNode.methods.join(', ')}</div>
                  </div>
                )}
                {selectedNode.statuses.length > 0 && (
                  <div>
                    <span className="text-text-muted">Status Codes</span>
                    <div className="text-text-primary mt-0.5">{selectedNode.statuses.sort().join(', ')}</div>
                  </div>
                )}
                {selectedNode.contentType && (
                  <div>
                    <span className="text-text-muted">Content Type</span>
                    <div className="text-text-primary mt-0.5">{selectedNode.contentType}</div>
                  </div>
                )}
              </div>
              {selectedNode.children.length > 0 && (
                <div>
                  <h3 className="text-xs font-medium text-text-secondary mb-2">Children ({selectedNode.children.length})</h3>
                  <div className="space-y-1">
                    {selectedNode.children.map((c, i) => (
                      <div key={i} className="flex items-center gap-2 px-2 py-1 bg-surface-2 rounded text-xs text-text-secondary">
                        <span className="truncate">{c.name}</span>
                        <span className="ml-auto flex items-center gap-1">
                          {c.methods.map(m => <span key={m} className="text-2xs font-mono">{m}</span>)}
                          <span className="text-2xs text-text-muted">({c.requestCount})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm">
              Select an item from the site map
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
