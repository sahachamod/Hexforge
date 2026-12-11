import { useEffect } from 'react'
import { useAppStore, type NavSection } from '../stores/app-store'

export interface Shortcut {
  key: string
  ctrl?: boolean
  shift?: boolean
  alt?: boolean
  description: string
  action: () => void
}

const NAV_TARGETS: NavSection[] = [
  'dashboard', 'proxy', 'proxy-history', 'repeater', 'intruder',
  'scanner', 'decoder', 'cheatsheets', 'settings'
]

export function useKeyboardShortcuts() {
  const { setCurrentView, setTheme, theme } = useAppStore()

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      const shift = e.shiftKey

      if (ctrl && !shift && e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key) - 1
        if (idx < NAV_TARGETS.length) {
          e.preventDefault()
          setCurrentView(NAV_TARGETS[idx])
        }
        return
      }

      if (ctrl && shift && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setTheme(theme === 'dark' ? 'light' : 'dark')
        return
      }

      if (ctrl && !shift && e.key.toLowerCase() === 'f') {
        const el = document.querySelector<HTMLInputElement>('input[placeholder*="earch"], input[placeholder*="ilter"]')
        if (el) { e.preventDefault(); el.focus() }
        return
      }

      if (e.key === 'Escape') {
        const modal = document.querySelector('.fixed.inset-0')
        if (modal) {
          const close = modal.querySelector<HTMLButtonElement>('button')
          if (close) close.click()
        }
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [setCurrentView, setTheme, theme])
}

export const SHORTCUTS: { keys: string; description: string }[] = [
  { keys: 'Ctrl+1-9', description: 'Switch between main sections' },
  { keys: 'Ctrl+Shift+D', description: 'Toggle dark/light theme' },
  { keys: 'Ctrl+F', description: 'Focus search field' },
  { keys: 'Escape', description: 'Close modal/dialog' },
]
