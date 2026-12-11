import React, { useState, useEffect, useCallback } from 'react'
import { FolderPlus, Plus, Tag, Search, Trash2, FileText, ChevronRight, ChevronDown, Folder, Star, Send, RefreshCw } from 'lucide-react'
import { cn } from '../../lib/utils'

interface OrgItem {
  id: string
  name: string
  type: 'folder' | 'request'
  parentId: string | null
  tags: string[]
  method?: string
  url?: string
  status?: number
  host?: string
  timestamp?: string
  children?: OrgItem[]
}

export function Organizer() {
  const [folders, setFolders] = useState<OrgItem[]>([
    { id: 'starred', name: 'Starred', type: 'folder', parentId: null, tags: [] },
    { id: 'interesting', name: 'Interesting', type: 'folder', parentId: null, tags: [] },
    { id: 'tested', name: 'Tested', type: 'folder', parentId: null, tags: [] },
    { id: 'vulnerable', name: 'Vulnerable', type: 'folder', parentId: null, tags: [] }
  ])
  const [historyItems, setHistoryItems] = useState<OrgItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['starred']))
  const [searchQuery, setSearchQuery] = useState('')
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [assignments, setAssignments] = useState<Map<string, string[]>>(new Map())
  const [tagInput, setTagInput] = useState('')

  const loadHistory = useCallback(async () => {
    try {
      const res = await window.omega.history.list({ limit: 500 })
      if (res.success && res.data) {
        const items = (Array.isArray(res.data) ? res.data : (res.data as any).items || []) as any[]
        setHistoryItems(items.map((t: any) => ({
          id: String(t.id),
          name: `${t.method} ${t.url || t.path || ''}`,
          type: 'request' as const,
          parentId: null,
          tags: [],
          method: t.method,
          url: t.url,
          status: t.responseStatusCode,
          host: t.host,
          timestamp: t.timestamp
        })))
      }
    } catch {}
  }, [])

  useEffect(() => { loadHistory() }, [loadHistory])

  const toggleFolder = (id: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const addFolder = () => {
    if (!newFolderName.trim()) return
    setFolders(prev => [...prev, { id: `folder-${Date.now()}`, name: newFolderName.trim(), type: 'folder', parentId: null, tags: [] }])
    setNewFolderName('')
    setShowNewFolder(false)
  }

  const assignToFolder = (itemId: string, folderId: string) => {
    setAssignments(prev => {
      const next = new Map(prev)
      const existing = next.get(folderId) || []
      if (existing.includes(itemId)) {
        next.set(folderId, existing.filter(id => id !== itemId))
      } else {
        next.set(folderId, [...existing, itemId])
      }
      return next
    })
  }

  const removeFromFolder = (itemId: string, folderId: string) => {
    setAssignments(prev => {
      const next = new Map(prev)
      const existing = next.get(folderId) || []
      next.set(folderId, existing.filter(id => id !== itemId))
      return next
    })
  }

  const getItemTags = (itemId: string): string[] => {
    const tags: string[] = []
    for (const [folderId, ids] of assignments) {
      if (ids.includes(itemId)) {
        const folder = folders.find(f => f.id === folderId)
        if (folder) tags.push(folder.name)
      }
    }
    return tags
  }

  const addTagToItem = (itemId: string) => {
    if (!tagInput.trim()) return
    const folderName = tagInput.trim()
    let folder = folders.find(f => f.name.toLowerCase() === folderName.toLowerCase())
    if (!folder) {
      folder = { id: `folder-${Date.now()}`, name: folderName, type: 'folder', parentId: null, tags: [] }
      setFolders(prev => [...prev, folder!])
    }
    assignToFolder(itemId, folder.id)
    setTagInput('')
  }

  const selectedItem = historyItems.find(i => i.id === selectedId)

  const filteredHistory = historyItems.filter(i =>
    !searchQuery || i.name.toLowerCase().includes(searchQuery.toLowerCase()) || (i.host || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  const methodColor = (m?: string) => {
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
    <div className="flex-1 flex overflow-hidden">
      <div className="w-64 border-r border-border bg-surface-1 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-border">
          <h1 className="text-sm font-semibold text-text-primary mb-2">Organizer</h1>
          <div className="relative">
            <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search requests..." className="w-full pl-7 pr-2 py-1 bg-surface-2 border border-border rounded text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
          </div>
        </div>

        <div className="p-2 border-b border-border">
          <div className="text-2xs font-medium text-text-muted uppercase tracking-wider mb-1 px-1">Collections</div>
          {folders.map(folder => {
            const folderItems = assignments.get(folder.id) || []
            return (
              <div key={folder.id}>
                <button onClick={() => toggleFolder(folder.id)}
                  className={cn('w-full flex items-center gap-1.5 px-2 py-1 text-xs rounded hover:bg-surface-2',
                    expandedFolders.has(folder.id) && 'bg-surface-2')}>
                  {expandedFolders.has(folder.id) ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  <Folder size={12} className="text-accent" />
                  <span className="text-text-primary truncate">{folder.name}</span>
                  <span className="ml-auto text-2xs text-text-muted">{folderItems.length}</span>
                </button>
                {expandedFolders.has(folder.id) && folderItems.map(itemId => {
                  const item = historyItems.find(i => i.id === itemId)
                  if (!item) return null
                  return (
                    <div key={itemId} className={cn('flex items-center gap-1 pl-7 pr-2 py-0.5 text-2xs cursor-pointer hover:bg-surface-2 rounded',
                      selectedId === itemId && 'bg-accent/10 text-accent')}
                      onClick={() => setSelectedId(itemId)}>
                      <span className={cn('font-mono font-bold', methodColor(item.method))}>{item.method}</span>
                      <span className="text-text-secondary truncate">{item.host}{item.url?.replace(/https?:\/\/[^/]+/, '')}</span>
                      <button onClick={(e) => { e.stopPropagation(); removeFromFolder(itemId, folder.id) }}
                        className="ml-auto text-text-muted hover:text-red-400"><Trash2 size={9} /></button>
                    </div>
                  )
                })}
              </div>
            )
          })}
          {showNewFolder ? (
            <div className="flex gap-1 px-1 mt-1">
              <input type="text" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addFolder()}
                placeholder="Folder name" className="flex-1 px-2 py-0.5 bg-surface-2 border border-border rounded text-2xs" autoFocus />
              <button onClick={addFolder} className="px-1.5 py-0.5 bg-accent text-white rounded text-2xs">Add</button>
            </div>
          ) : (
            <button onClick={() => setShowNewFolder(true)}
              className="flex items-center gap-1 px-2 py-1 text-2xs text-text-muted hover:text-accent mt-1">
              <FolderPlus size={11} /> New Collection
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto py-1">
          <div className="flex items-center justify-between px-3 py-1">
            <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">History ({filteredHistory.length})</span>
            <button onClick={loadHistory} className="text-text-muted hover:text-accent"><RefreshCw size={10} /></button>
          </div>
          {filteredHistory.length === 0 ? (
            <div className="p-4 text-center text-text-muted text-xs">
              {searchQuery ? 'No matches' : 'No requests yet. Browse through the proxy to populate.'}
            </div>
          ) : (
            filteredHistory.map(item => (
              <button key={item.id} onClick={() => setSelectedId(item.id)}
                className={cn('w-full flex items-center gap-1.5 px-3 py-1 text-xs text-left hover:bg-surface-2',
                  selectedId === item.id && 'bg-accent-muted text-accent')}>
                <span className={cn('font-mono font-bold text-2xs w-10', methodColor(item.method))}>{item.method}</span>
                <span className="truncate text-text-secondary text-2xs">{item.host}{(item.url || '').replace(/https?:\/\/[^/]+/, '')}</span>
                {item.status && <span className={cn('ml-auto text-2xs font-mono',
                  item.status < 300 ? 'text-green-400' : item.status < 400 ? 'text-blue-400' : item.status < 500 ? 'text-orange-400' : 'text-red-400'
                )}>{item.status}</span>}
                {getItemTags(item.id).length > 0 && <Tag size={8} className="text-accent flex-shrink-0" />}
              </button>
            ))
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {selectedItem ? (
          <div className="max-w-3xl space-y-4">
            <div className="flex items-center gap-3">
              <span className={cn('text-sm font-mono font-bold', methodColor(selectedItem.method))}>{selectedItem.method}</span>
              <span className="text-sm text-text-primary font-mono break-all">{selectedItem.url}</span>
              {selectedItem.status && (
                <span className={cn('px-2 py-0.5 rounded text-xs font-mono',
                  selectedItem.status < 300 ? 'bg-green-500/10 text-green-400' : selectedItem.status < 400 ? 'bg-blue-500/10 text-blue-400' : 'bg-red-500/10 text-red-400'
                )}>{selectedItem.status}</span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div><span className="text-text-muted">Host</span><div className="text-text-primary mt-0.5">{selectedItem.host || 'N/A'}</div></div>
              <div><span className="text-text-muted">Timestamp</span><div className="text-text-primary mt-0.5">{selectedItem.timestamp || 'N/A'}</div></div>
              <div><span className="text-text-muted">ID</span><div className="text-text-primary mt-0.5">#{selectedItem.id}</div></div>
            </div>

            <div>
              <div className="text-xs font-medium text-text-secondary mb-2">Tags</div>
              <div className="flex flex-wrap gap-1 mb-2">
                {getItemTags(selectedItem.id).map(tag => (
                  <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-accent/10 text-accent rounded text-2xs">
                    <Tag size={9} /> {tag}
                  </span>
                ))}
                {getItemTags(selectedItem.id).length === 0 && <span className="text-2xs text-text-muted">No tags</span>}
              </div>
              <div className="flex gap-1">
                <input type="text" value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTagToItem(selectedItem.id)}
                  placeholder="Add tag or collection..." className="flex-1 px-2 py-1 bg-surface-2 border border-border rounded text-xs" />
                <button onClick={() => addTagToItem(selectedItem.id)} className="px-2 py-1 bg-accent text-white rounded text-xs">Add</button>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-text-secondary mb-2">Add to Collection</div>
              <div className="flex flex-wrap gap-1">
                {folders.map(folder => {
                  const isIn = (assignments.get(folder.id) || []).includes(selectedItem.id)
                  return (
                    <button key={folder.id} onClick={() => assignToFolder(selectedItem.id, folder.id)}
                      className={cn('flex items-center gap-1 px-2 py-1 rounded text-xs border transition-colors',
                        isIn ? 'border-accent bg-accent/10 text-accent' : 'border-border bg-surface-2 text-text-muted hover:border-accent/30')}>
                      {isIn ? <Star size={10} className="fill-current" /> : <Folder size={10} />} {folder.name}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button onClick={() => {
                const params = new URLSearchParams()
                params.set('url', selectedItem.url || '')
                params.set('method', selectedItem.method || 'GET')
              }}
                className="flex items-center gap-1 px-3 py-1.5 bg-surface-2 border border-border rounded text-xs text-text-secondary hover:border-accent/30">
                <Send size={11} /> Send to Repeater
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-text-muted">
            <div className="text-center">
              <Folder size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Select a request to organize</p>
              <p className="text-2xs mt-1">Tag and group requests into collections for easy reference</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
