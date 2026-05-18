import React, { useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { TitleBar } from './components/layout/TitleBar'
import { Sidebar } from './components/layout/Sidebar'
import Dashboard from './routes/Dashboard'
import Processes from './routes/Processes'
import Cleaner from './routes/Cleaner'
import Startup from './routes/Startup'
import Settings from './routes/Settings'
import Optimize from './routes/Optimize'
import Disk from './routes/Disk'
import Recommendations from './routes/Recommendations'
import { useSettingsStore } from './store/settings'
import { useTranslation } from 'react-i18next'

export default function App(): JSX.Element {
  const load = useSettingsStore((s) => s.load)
  const settings = useSettingsStore((s) => s.settings)
  const { i18n } = useTranslation()

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (settings) i18n.changeLanguage(settings.locale)
  }, [settings, i18n])

  return (
    <HashRouter>
      <div className="h-screen flex flex-col bg-bg text-text">
        <TitleBar />
        <div className="flex-1 flex overflow-hidden">
          <Sidebar />
          <NavBridge />
          <main className="flex-1 overflow-auto p-6">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/recommendations" element={<Recommendations />} />
              <Route path="/processes" element={<Processes />} />
              <Route path="/cleaner" element={<Cleaner />} />
              <Route path="/optimize" element={<Optimize />} />
              <Route path="/disk" element={<Disk />} />
              <Route path="/startup" element={<Startup />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </div>
      </div>
    </HashRouter>
  )
}

function NavBridge(): null {
  const navigate = useNavigate()
  useEffect(() => {
    function handler(e: Event): void {
      const detail = (e as CustomEvent<string>).detail
      if (typeof detail === 'string') navigate(detail)
    }
    window.addEventListener('app:navigate', handler as EventListener)
    return () => window.removeEventListener('app:navigate', handler as EventListener)
  }, [navigate])
  return null
}
