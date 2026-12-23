import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import type { AppTheme } from '../../shared/types'
import { useSyncTheme } from '../utils/theme'
import '../styles/globals.css'

function DismissZoneApp(): React.JSX.Element {
  const [hovering, setHovering] = useState(false)
  const [theme, setTheme] = useState<AppTheme>('light')

  useSyncTheme(theme)

  useEffect(() => {
    let mounted = true
    void window.clipp
      .getSettings()
      .then((s) => {
        if (mounted) setTheme(s.theme)
      })
      .catch(() => {})

    const unsubHover = window.clipp.onDismissHoverChanged((nextHovering) => {
      setHovering(nextHovering)
    })
    const unsubSettings = window.clipp.onSettingsChanged((s) => {
      setTheme(s.theme)
    })

    return () => {
      mounted = false
      unsubHover()
      unsubSettings()
    }
  }, [])

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-transparent overflow-hidden select-none">
      <div
        className={[
          'flex items-center gap-2 px-4 py-2.5 rounded-full border transition-all duration-150 ease-out',
          hovering
            ? 'scale-105 bg-rose-600/95 border-rose-400 text-white shadow-[0_6px_18px_rgba(225,29,72,0.42)]'
            : 'scale-100 bg-white/95 dark:bg-slate-900/90 border-[#CFE0FA] dark:border-slate-700/90 text-slate-700 dark:text-slate-100 shadow-[0_4px_14px_rgba(15,23,42,0.22)]'
        ].join(' ')}
      >
        <span
          className={[
            'flex items-center justify-center w-5 h-5 rounded-full text-xs font-bold',
            hovering
              ? 'bg-white/20 text-white'
              : 'bg-[#E8F0FE] dark:bg-slate-800 text-[#2563EB] dark:text-blue-400'
          ].join(' ')}
        >
          ✕
        </span>
        <span className="text-xs font-semibold tracking-wide">Drop to hide</span>
      </div>
    </div>
  )
}

const rootEl = document.getElementById('root')
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <DismissZoneApp />
    </React.StrictMode>
  )
}
