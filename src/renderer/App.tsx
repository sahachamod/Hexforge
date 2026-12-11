import React, { useEffect } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { Header } from './components/layout/Header'
import { StatusBar } from './components/layout/StatusBar'
import { AIChatPanel } from './components/layout/AIChatPanel'
import { SessionRestoreDialog } from './components/layout/SessionRestoreDialog'
import { CurrentPage } from './AppRouter'
import { useAppStore } from './stores/app-store'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'

export default function App() {
  const { setActiveProject, setProjects, setTheme } = useAppStore()
  useKeyboardShortcuts()

  useEffect(() => {
    async function init() {
      const settingsResult = await window.omega.settings.getAll()
      if (settingsResult.success && settingsResult.data) {
        setTheme(settingsResult.data.theme)
      }

      const projectsResult = await window.omega.projects.list()
      if (projectsResult.success && projectsResult.data) {
        setProjects(projectsResult.data)
      }

      const activeResult = await window.omega.projects.getActive()
      if (activeResult.success && activeResult.data) {
        setActiveProject(activeResult.data)
      }
    }

    init()
  }, [])

  return (
    <div className="flex flex-col h-screen bg-surface-0 text-text-primary">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 flex overflow-hidden bg-surface-0">
            <CurrentPage />
            <AIChatPanel />
          </main>
        </div>
      </div>
      <StatusBar />
      <SessionRestoreDialog />
    </div>
  )
}
