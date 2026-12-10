import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './app/App'
import './index.css'

registerSW({
  immediate: true,
  onOfflineReady() {
    // erst nach dem Rendern verfügbar
    setTimeout(() => import('./ui/kit').then(({ toast }) => toast('Offline bereit – die App läuft jetzt auch ohne Netz.', 'info')), 1500)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
