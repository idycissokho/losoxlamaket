import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import './index.css'
import './features/features.css'
import App from './app/App'
import { unlockAudio } from './lib/audio'
import { unlockSounds } from './lib/sounds'
import { registerServiceWorker } from './lib/install'
import { wakeApi } from './lib/api'

// N'importe quel toucher débloque le son (règle des navigateurs), pas seulement le bouton « Alarme » :
// le téléphone le suspend souvent (écran éteint, autre appli), on le relance à chaque toucher et au retour.
window.addEventListener(
  'pointerdown',
  () => {
    unlockSounds()
    unlockAudio()
  },
  { capture: true, passive: true },
)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) unlockSounds()
})
registerServiceWorker()
wakeApi()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* reducedMotion="user" : respecte prefers-reduced-motion */}
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
