import React, { useState, useEffect, useRef } from 'react'
import {
  Search, Bell, Moon, Sun, ChevronDown, Plus, FolderOpen,
  Shield, Square, Play, X, Bot
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../stores/app-store'

export function Header() {
  const {
    theme, setTheme, activeProject, projects,
    setCurrentView, setActiveProject, proxyStatus, setProxyStatus,
    aiPanelOpen, toggleAIPanel
  } = useAppStore()
  const [showProjectMenu, setShowProjectMenu] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifications] = useState<string[]>([])
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setShowSearch(s => !s)
      }
      if (e.key === 'Escape') {
        setShowSearch(false)
        setShowProjectMenu(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    if (showSearch && searchRef.current) searchRef.current.focus()
  }, [showSearch])

  const handleThemeToggle = async () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try { await window.omega.settings.set('theme', next) } catch {}
  }

  const handleSwitchProject = async (id: string) => {
    const result = await window.omega.projects.switch(id)
    if (result.success && result.data) setActiveProject(result.data)
    setShowProjectMenu(false)
  }

  const toggleProxy = async () => {
    if (proxyStatus.running) {
      const result = await window.omega.proxy.stop()
      if (result.success) setProxyStatus({ ...proxyStatus, running: false })
    } else {
      const result = await window.omega.proxy.start()
      if (result.success) setProxyStatus({ ...proxyStatus, running: true })
    }
  }

  const handleSearch = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      setCurrentView('search')
      setShowSearch(false)
    }
  }

  return (
    <div className="h-10 bg-surface-1 border-b border-border flex items-center px-3 gap-2 select-none flex-shrink-0">
      {/* Project Selector */}
      <div className="relative">
        <button
          onClick={() => setShowProjectMenu(!showProjectMenu)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 hover:bg-surface-3 text-xs text-text-primary transition-colors"
        >
          <FolderOpen size={12} className="text-text-muted" />
          <span className="max-w-[160px] truncate font-medium">{activeProject?.name || 'No Project'}</span>
          <ChevronDown size={10} className="text-text-muted" />
        </button>

        {showProjectMenu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowProjectMenu(false)} />
            <div className="absolute top-full left-0 mt-1 w-56 bg-surface-2 border border-border rounded-lg shadow-xl z-50 py-1 max-h-80 overflow-y-auto">
              {projects.length === 0 && (
                <div className="px-3 py-2 text-2xs text-text-muted">No projects yet</div>
              )}
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSwitchProject(p.id)}
                  className={cn(
                    'w-full text-left px-3 py-1.5 text-xs hover:bg-surface-3 transition-colors flex items-center gap-2',
                    p.id === activeProject?.id ? 'text-accent font-medium' : 'text-text-secondary'
                  )}
                >
                  <FolderOpen size={11} className="flex-shrink-0" />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
              <div className="border-t border-border mt-1 pt-1">
                <button
                  onClick={() => { setShowProjectMenu(false); setCurrentView('dashboard') }}
                  className="w-full text-left px-3 py-1.5 text-xs text-accent hover:bg-surface-3 transition-colors flex items-center gap-2"
                >
                  <Plus size={11} /> New Project
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Proxy Toggle */}
      <button
        onClick={toggleProxy}
        className={cn(
          'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-2xs font-medium transition-colors',
          proxyStatus.running
            ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25'
            : 'bg-surface-2 text-text-muted hover:bg-surface-3 hover:text-text-secondary'
        )}
      >
        {proxyStatus.running ? <Square size={9} /> : <Play size={9} />}
        {proxyStatus.running ? 'Proxy On' : 'Proxy Off'}
      </button>

      {/* Search */}
      <div className="relative">
        <button
          onClick={() => setShowSearch(!showSearch)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 hover:bg-surface-3 text-text-muted text-2xs transition-colors"
        >
          <Search size={11} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden sm:inline ml-1 px-1 py-0.5 rounded bg-surface-3 text-2xs text-text-muted font-mono">⌘K</kbd>
        </button>
      </div>

      {/* AI Panel Toggle */}
      <button
        onClick={toggleAIPanel}
        className={cn(
          'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-2xs font-medium transition-colors',
          aiPanelOpen
            ? 'bg-accent/15 text-accent hover:bg-accent/25'
            : 'bg-surface-2 text-text-muted hover:bg-surface-3 hover:text-text-secondary'
        )}
        title="Toggle AI Assistant"
      >
        <Bot size={12} />
        <span className="hidden sm:inline">AI</span>
      </button>

      {/* Theme Toggle */}
      <button
        onClick={handleThemeToggle}
        className="p-1.5 rounded-md hover:bg-surface-2 text-text-muted hover:text-text-secondary transition-colors"
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
      </button>

      {/* Notifications */}
      <button className="relative p-1.5 rounded-md hover:bg-surface-2 text-text-muted hover:text-text-secondary transition-colors">
        <Bell size={14} />
        {notifications.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-red-500 text-white text-2xs font-bold rounded-full flex items-center justify-center">
            {notifications.length}
          </span>
        )}
      </button>

      {/* Search Overlay */}
      {showSearch && (
        <>
          <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setShowSearch(false)} />
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[500px] bg-surface-1 border border-border rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Search size={16} className="text-text-muted flex-shrink-0" />
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={handleSearch}
                placeholder="Search requests, findings, tools..."
                className="flex-1 bg-transparent text-sm text-text-primary placeholder-text-muted focus:outline-none"
              />
              <button onClick={() => setShowSearch(false)} className="p-1 hover:bg-surface-2 rounded text-text-muted">
                <X size={14} />
              </button>
            </div>
            <div className="p-3 text-xs text-text-muted">
              <div className="flex items-center justify-between py-1.5 px-2 hover:bg-surface-2 rounded cursor-pointer" onClick={() => { setCurrentView('proxy-history'); setShowSearch(false) }}>
                <span>Search HTTP History</span>
                <span className="text-2xs">↵</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-2 hover:bg-surface-2 rounded cursor-pointer" onClick={() => { setCurrentView('findings'); setShowSearch(false) }}>
                <span>Search Findings</span>
                <span className="text-2xs">↵</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-2 hover:bg-surface-2 rounded cursor-pointer" onClick={() => { setCurrentView('decoder'); setShowSearch(false) }}>
                <span>Open Decoder</span>
                <span className="text-2xs">↵</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
