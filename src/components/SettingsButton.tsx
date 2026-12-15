// Roue « Réglages » de l'en-tête (décision du porteur, déc. 2026) : remplace le bouton « En ligne ».
// Le point sur la roue garde l'état visible (vert en ligne, gris hors ligne, rouge sans réseau) ;
// la feuille regroupe les réglages : en ligne, alarme + notifications, voix wolof, installer, profil.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { useSession } from '../app/session'
import { announce, isVoiceOn, setVoiceOn, unlockAudio } from '../lib/audio'
import { p } from '../lib/phrases'
import { canToggle, isOnline, setOnline, useNetwork } from '../lib/presence'
import { enablePush, pushState, sendPushTest, type PushState } from '../lib/push'
import { isSoundOn, playSound, setSoundOn, unlockSounds } from '../lib/sounds'
import { VOICE_ENABLED } from '../lib/features'
import { BottomSheet } from './BottomSheet'
import { InstallButton } from './InstallButton'
import { IconBell, IconCheck, IconChevron, IconClose, IconGear, IconSpeaker, IconSpeakerOff, IconUser } from './icons'
import { RoleDot } from './RoleBadge'
import { ROLE_META } from './roleMeta'
import { spring } from '../motion/variants'

export function SettingsButton() {
  const { profile } = useSession()
  const network = useNetwork()
  const [open, setOpen] = useState(false)
  const on = network && (profile ? isOnline(profile) : true)
  const state = !network ? 'is-nonet' : on ? 'is-on' : 'is-off'
  return (
    <>
      <motion.button
        type="button"
        className={`btn btn-icon settings-btn ${profile ? state : ''}`}
        // Le rôle reste visible sur chaque écran : bordure de la roue à la couleur du métier.
        style={profile ? { borderColor: ROLE_META[profile.role].color } : undefined}
        aria-label={profile ? `Réglages · ${!network ? 'Pas de réseau' : on ? 'En ligne' : 'Hors ligne'}` : 'Réglages'}
        whileTap={{ scale: 0.92 }}
        transition={spring}
        onClick={() => {
          setOpen(true)
          void announce([p('reglages')])
        }}
      >
        <IconGear size={26} />
        {profile && <span className="online-dot settings-dot" aria-hidden="true" />}
      </motion.button>
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Réglages">
        <SettingsPanel onClose={() => setOpen(false)} />
      </BottomSheet>
    </>
  )
}

function SettingsPanel({ onClose }: { onClose: () => void }) {
  const { user, profile } = useSession()
  return (
    <div className="settings">
      <h2 className="settings-title">
        <IconGear size={24} className="gold-text" /> Réglages
      </h2>
      {/* Le profil en haut des réglages (plus de rond du profil dans l'en-tête). */}
      {profile && (
        <Link to="/profil" className="set-profile" onClick={onClose} style={{ borderColor: ROLE_META[profile.role].color }}>
          <RoleDot role={profile.role} size={44} />
          <span className="set-label">
            {profile.name}
            <span className="set-sub">
              {ROLE_META[profile.role].label}
              {profile.place ? ` · Place ${profile.place}` : ''}
            </span>
          </span>
          <IconChevron size={22} className="gold-text" />
        </Link>
      )}
      <ul className="set-list">
        {user && profile && <OnlineRow />}
        <SoundRow />
        {user && <AlarmRow />}
        {VOICE_ENABLED && <VoiceRow />}
      </ul>
      <InstallButton />
      {!profile && (
        <Link to="/connexion" className="btn btn-wide set-profile" onClick={onClose}>
          <IconUser size={26} className="gold-text" />
          <span>Se connecter</span>
        </Link>
      )}
    </div>
  )
}

function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`switch${on ? ' is-on' : ''}`}
      disabled={disabled}
      onClick={onChange}
    >
      <span className="switch-knob" />
    </button>
  )
}

function OnlineRow() {
  const { user, profile } = useSession()
  const network = useNetwork()
  if (!user || !profile) return null
  const toggleable = canToggle(profile)
  const chosen = isOnline(profile)
  const on = network && chosen
  const toggle = async () => {
    if (!network) return void announce([p('hors_ligne')], { force: true })
    const next = !chosen
    await setOnline(user.uid, profile, next)
    void playSound(next ? 'success' : 'tap')
    void announce([next ? p('en_ligne') : p('pas_en_ligne')])
  }
  return (
    <li className={`set-row ${on ? 'is-on' : network ? 'is-off' : 'is-nonet'}`}>
      <span className="set-ico">
        <span className="online-dot" aria-hidden="true" />
      </span>
      <span className="set-label">{!network ? 'Pas de réseau' : on ? 'En ligne' : 'Hors ligne'}</span>
      {toggleable ? (
        <Switch on={on} label="En ligne" onChange={toggle} disabled={!network} />
      ) : (
        on && <IconCheck size={22} style={{ color: 'var(--ok)' }} />
      )}
    </li>
  )
}

/** Un seul toucher : son débloqué + notifications du téléphone (alertes appli fermée) + test du serveur. */
function AlarmRow() {
  const { user } = useSession()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void pushState().then(setState)
  }, [])
  if (!user || !state) return null

  const activate = async () => {
    unlockSounds()
    unlockAudio()
    setBusy(true)
    // Demandé pendant le toucher, sinon le navigateur refuse.
    const push = state === 'default' ? enablePush(user.uid).catch(() => 'default' as const) : Promise.resolve(state)
    await playSound('newRequest')
    const next = await push
    setState(next)
    if (next === 'granted') {
      if ((await sendPushTest()) > 0) void announce([p('notif_ok')])
    } else if (next === 'denied') void announce([p('notif_bloquees')], { force: true })
    else void announce([p('pare')])
    setBusy(false)
  }

  return (
    <li className={`set-row ${state === 'granted' ? 'is-on' : state === 'denied' ? 'is-nonet' : ''}`}>
      <span className="set-ico">
        <IconBell size={24} />
      </span>
      <span className="set-label">
        Alarme
        <span className="set-sub">
          {state === 'granted'
            ? 'Notifications ✓'
            : state === 'denied'
              ? 'Bloquées'
              : state === 'unsupported'
                ? 'Son seulement'
                : 'Notifications'}
        </span>
      </span>
      <motion.button
        type="button"
        className={`btn set-action${state === 'default' ? ' btn-primary alarm-pulse' : ''}`}
        whileTap={{ scale: 0.94 }}
        transition={spring}
        disabled={busy}
        onClick={activate}
      >
        {state === 'denied' ? <IconClose size={20} /> : state === 'default' ? <IconBell size={20} /> : <IconCheck size={20} />}
        {state === 'default' ? 'Activer' : 'Tester'}
      </motion.button>
    </li>
  )
}

/** Son des alarmes et des bips ; coupé, le téléphone vibre encore. */
function SoundRow() {
  const [sound, setSound] = useState(isSoundOn())
  return (
    <li className={`set-row ${sound ? 'is-on' : 'is-off'}`}>
      <span className="set-ico">{sound ? <IconSpeaker size={24} /> : <IconSpeakerOff size={24} />}</span>
      <span className="set-label">{sound ? 'Son' : 'Son coupé'}</span>
      <Switch
        on={sound}
        label="Son"
        onChange={() => {
          setSoundOn(!sound)
          setSound(!sound)
          if (!sound) void playSound('success')
        }}
      />
    </li>
  )
}

function VoiceRow() {
  const [voice, setVoice] = useState(isVoiceOn())
  return (
    <li className={`set-row ${voice ? 'is-on' : 'is-off'}`}>
      <span className="set-ico">
        <span aria-hidden="true">🗣</span>
      </span>
      <span className="set-label">{voice ? 'Voix wolof' : 'Voix coupée'}</span>
      <Switch
        on={voice}
        label="Voix wolof"
        onChange={() => {
          setVoiceOn(!voice)
          setVoice(!voice)
        }}
      />
    </li>
  )
}
