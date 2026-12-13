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

// Premier toucher : débloque le son (règle des navigateurs).
window.addEventListener(
  'pointerdown',
  () => {
    unlockSounds()
    unlockAudio()
  },
  { once: true, capture: true },
)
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
