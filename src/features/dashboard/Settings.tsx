// Réglages du pilote : frais de course, plafond des nouveaux coursiers, connexion de test (code 123456),
// validation automatique des coursiers. Écrits dans config/app (fusion : ne jamais effacer une autre clé).
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { playSound } from '../../lib/sounds'
import { VOICE_ENABLED } from '../../lib/features'
import { PageHead } from './Dashboard'

interface Config {
  courseFee: number
  newCourierCap: number
  testLogin: boolean
  autoApproveCouriers: boolean
}

export function Settings() {
  const [cfg, setCfg] = useState<Config | null>(null)
  const [fee, setFee] = useState('')
  const [cap, setCap] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(
    () =>
      onSnapshot(doc(db, 'config', 'app'), (snap) => {
        const c: Config = {
          courseFee: snap.get('courseFee') ?? 200,
          newCourierCap: snap.get('newCourierCap') ?? 50000,
          testLogin: snap.get('testLogin') !== false,
          autoApproveCouriers: snap.get('autoApproveCouriers') !== false,
        }
        setCfg(c)
        setFee((f) => (f === '' ? String(c.courseFee) : f))
        setCap((v) => (v === '' ? String(c.newCourierCap) : v))
      }),
    [],
  )
  const save = async (patch: Partial<Config>, text: string) => {
    setMsg(null)
    try {
      await setDoc(doc(db, 'config', 'app'), { ...patch, updatedAt: serverTimestamp() }, { merge: true })
      void playSound('success')
      setMsg({ ok: true, text })
    } catch (e) {
      console.error('[dashboard] réglages', e)
      setMsg({ ok: false, text: 'Enregistrement refusé' })
    }
  }
  const num = (s: string) => Math.max(0, Math.round(Number(s.replace(/\s/g, '')) || 0))

  return (
    <>
      <PageHead title="Réglages" sub="Pris en compte tout de suite, sur tous les téléphones" />
      {msg && <p className={msg.ok ? 'db-ok' : 'db-error'}>{msg.text}</p>}
      <section className="db-grid-2">
        <form
          className="db-card db-form"
          onSubmit={(e) => {
            e.preventDefault()
            const courseFee = Math.min(10000, num(fee))
            void save({ courseFee, newCourierCap: num(cap) }, 'Montants enregistrés')
          }}
        >
          <h2>Montants</h2>
          <label>
            <span>Frais de course (F)</span>
            <input inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} />
            <small>Ajouté au prix quand un coursier livre. Actuel : {cfg?.courseFee ?? '…'} F</small>
          </label>
          <label>
            <span>Plafond d’un nouveau coursier (F)</span>
            <input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} />
            <small>Montant maximum qu’un coursier débutant peut encaisser</small>
          </label>
          <button type="submit" className="db-btn is-gold">
            Enregistrer
          </button>
        </form>
        <div className="db-card db-form">
          <h2>Accès</h2>
          <Toggle
            label="Connexion de test (code 123456, sans SMS)"
            hint={
              cfg?.testLogin
                ? '⚠️ Quiconque connaît un numéro entre sur ce compte. À couper avant l’ouverture au public.'
                : 'Coupée : connexion par vrai SMS'
            }
            on={cfg?.testLogin}
            onChange={(v) => void save({ testLogin: v }, v ? 'Connexion de test activée' : 'Connexion de test coupée')}
          />
          <Toggle
            label="Coursiers actifs dès l’inscription"
            hint={cfg?.autoApproveCouriers ? 'Pas de validation par l’admin' : 'Chaque coursier attend votre validation'}
            on={cfg?.autoApproveCouriers}
            onChange={(v) => void save({ autoApproveCouriers: v }, 'Validation des coursiers mise à jour')}
          />
          <h2>Contenu</h2>
          <div className="db-links">
            {VOICE_ENABLED && (
              <Link to="/admin/voix" className="db-btn">
                Voix wolof
              </Link>
            )}
            <Link to="/admin/catalogue" className="db-btn">
              Catalogue
            </Link>
            <Link to="/admin/stats" className="db-btn">
              Indicateurs du pilote
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean | undefined; onChange: (v: boolean) => void }) {
  return (
    <div className="db-toggle-row">
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={!!on}
        aria-label={label}
        className={`db-toggle${on ? ' is-on' : ''}`}
        disabled={on === undefined}
        onClick={() => onChange(!on)}
      >
        <span />
      </button>
    </div>
  )
}
