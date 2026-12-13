// En-tête blanc souligné d'or : retour, logo, réglage voix, profil.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { isVoiceOn, setVoiceOn } from '../lib/audio'
import { IconBack, IconSpeaker, IconSpeakerOff, IconUser } from './icons'
import { Logo } from './Logo'

export function Header({ back, profile = true }: { back?: boolean | string; profile?: boolean }) {
  const nav = useNavigate()
  const [voice, setVoice] = useState(isVoiceOn())
  return (
    <header className="app-header">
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
    </header>
  )
}
