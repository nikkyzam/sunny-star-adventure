import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import './index.css'
import App from './App.tsx'

// the offline helper (see vite.config.ts); game portals host the game themselves
if (import.meta.env.PROD && 'serviceWorker' in navigator && !/^(poki|crazygames)$/.test(import.meta.env.VITE_ADS ?? '')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* hash routing works from any sub-path (GitHub Pages serves under /<repo>/) */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
