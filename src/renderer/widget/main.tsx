import React from 'react'
import ReactDOM from 'react-dom/client'
import '../styles/globals.css'
import { WidgetApp } from './WidgetApp'

const rootEl = document.getElementById('root')
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <WidgetApp />
    </React.StrictMode>
  )
}
