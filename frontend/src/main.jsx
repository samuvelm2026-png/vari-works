import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import '@fontsource-variable/inter'
import './index.css'
import './motion.css'

// Only the initial document owns the splash. A slow session check falls back to the route loader.
const splash = document.getElementById('vw-start')
function finishStartup() {
  clearTimeout(limit)
  window.removeEventListener('vw:ready', finishStartup)
  splash?.classList.add('ready')
  splash?.setAttribute('aria-hidden','true')
  setTimeout(() => splash?.remove(), 200)
}
const limit = setTimeout(finishStartup, 3000)
window.addEventListener('vw:ready', finishStartup)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)
import './compact.css'
import './workspace.css'

import './workspace-theme.css'
import './smart-sidebar.css'
import './workspace-updates.css'
