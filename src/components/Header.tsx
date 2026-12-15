// En-tête blanc souligné d'or : retour, logo calé à gauche, roue « Réglages » (état en ligne), profil.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useSession } from '../app/session'
import { isVoiceOn, setVoiceOn } from '../lib/audio'
import { InstallBanner } from './InstallBanner'
import { IconBack, IconBell, IconUser } from './icons'
import { Logo } from './Logo'
import { RoleDot } from './RoleBadge'
import { ROLE_META } from './roleMeta'
import { SettingsButton } from './SettingsButton'

export function Header({ back, profile = true }: { back?: boolean | string; profile?: boolean }) {
  const nav = useNavigate()
  const { profile: me } = useSession()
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
      <Logo size={32} withName />
      <div className="app-header-side app-header-right">
        {/* Roue « Réglages » à la place de « En ligne » (décision du porteur, déc. 2026) : en ligne, alarme,
            notifications, voix, installer ; le point sur la roue garde l'état en ligne visible. */}
        <SettingsButton />
        {profile && (
          // Le rôle reste visible sur chaque écran : rond de couleur + icône du métier.
          <Link
            to="/profil"
            className="btn btn-icon header-role"
            aria-label={me ? `Profil : ${ROLE_META[me.role].label}` : 'Profil'}
            style={me ? { borderColor: ROLE_META[me.role].color } : undefined}
          >
            {me ? <RoleDot role={me.role} size={38} /> : <IconUser />}
          </Link>
        )}
      </div>
      <InstallBanner />
    </header>
  )
}

export function VoiceToggle({ wide }: { wide?: boolean }) {
  const [voice, setVoice] = useState(isVoiceOn())
  return (
    <button
      type="button"
      className={wide ? 'btn btn-wide' : 'btn btn-icon'}
      aria-pressed={voice}
      aria-label="Voix"
      onClick={() => {
        setVoiceOn(!voice)
        setVoice(!voice)
      }}
    >
      <IconBell className={voice ? 'gold-text' : undefined} />
      {wide && (voice ? 'Voix wolof' : 'Voix coupée')}
    </button>
  )
}
