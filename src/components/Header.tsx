// En-tête blanc souligné d'or : retour, logo, réglage voix, profil.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { isVoiceOn, setVoiceOn } from '../lib/audio'
import { InstallBanner } from './InstallBanner'
import { IconBack, IconSpeaker, IconSpeakerOff, IconUser } from './icons'
import { Logo } from './Logo'

export function Header({ back, profile = true }: { back?: boolean | string; profile?: boolean }) {
  const nav = useNavigate()
  const [voice, setVoice] = useState(isVoiceOn())
  const ref = useRef<HTMLElement>(null)
  // Hauteur réelle de l'en-tête (avec ou sans bandeau « Installer ») → --header-h pour .screen.
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const ro = new ResizeObserver(() => root.style.setProperty('--header-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--header-h')
    }
  }, [])
  return (
    <header className="app-header" ref={ref}>
      <div className="app-header-side">
        {back && (
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Retour"
            onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}
          >
            <IconBack />
          </button>
        )}
      </div>
      <Logo size={40} withName />
      <div className="app-header-side app-header-right">
        <button
          type="button"
          className="btn btn-icon"
          aria-pressed={voice}
          aria-label="Voix"
          onClick={() => {
            setVoiceOn(!voice)
            setVoice(!voice)
          }}
        >
          {voice ? <IconSpeaker className="gold-text" /> : <IconSpeakerOff />}
        </button>
        {profile && (
          <Link to="/profil" className="btn btn-icon" aria-label="Profil">
            <IconUser />
          </Link>
        )}
      </div>
      <InstallBanner />
    </header>
  )
}
