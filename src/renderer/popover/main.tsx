import React from 'react'
import ReactDOM from 'react-dom/client'
import '../styles/globals.css'
import { PopoverApp } from './PopoverApp'

const rootEl = document.getElementById('root')
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <PopoverApp />
    </React.StrictMode>
  )
}
