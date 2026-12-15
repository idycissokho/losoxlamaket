// Connexion au tableau de bord : e-mail + mot de passe (décision du porteur, déc. 2026 : pas de numéro de
// téléphone pour l'admin). Le serveur vérifie que l'adresse est autorisée (ADMIN_EMAILS) et donne le rôle.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { FirebaseError } from 'firebase/app'
import { sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { callable } from '../../lib/api'
import { auth } from '../../lib/firebase'
import { Logo } from '../../components/Logo'
import './dashboard.css'

const adminLogin = callable<Record<string, never>, { ok: boolean }>('adminLogin')

function message(e: unknown): string {
  const code = e instanceof FirebaseError ? e.code : ''
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(code))
    return 'E-mail ou mot de passe incorrect.'
  if (code === 'auth/too-many-requests') return 'Trop d’essais. Réessayez dans quelques minutes.'
  if (code === 'auth/operation-not-allowed') return 'Connexion par e-mail non activée dans Firebase.'
  if (code === 'functions/permission-denied') return 'Cette adresse n’a pas accès au tableau de bord.'
  if (code === 'functions/unavailable' || code === 'auth/network-request-failed') return 'Réseau indisponible. Réessayez.'
  return 'Connexion impossible. Réessayez.'
}

export function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
      // Le serveur donne le rôle admin ; la session le lit et le tableau de bord s'ouvre.
      await adminLogin({})
    } catch (err) {
      console.error('[admin] connexion', err)
      if (auth.currentUser) await signOut(auth).catch(() => {})
      setMsg({ ok: false, text: message(err) })
      setBusy(false)
    }
  }

  const reset = async () => {
    if (!email.trim()) {
      setMsg({ ok: false, text: 'Écrivez d’abord votre e-mail.' })
      return
    }
    try {
      await sendPasswordResetEmail(auth, email.trim())
    } catch (err) {
      console.warn('[admin] mot de passe', err)
    }
    // Même réponse dans tous les cas : on ne révèle pas quelles adresses existent.
    setMsg({ ok: true, text: 'Si ce compte existe, un e-mail pour changer le mot de passe vient de partir.' })
  }

  return (
    <main className="db-login">
      <form className="db-login-card" onSubmit={submit}>
        <div className="db-login-brand">
          <Logo size={44} />
          <span>
            <b>PièceVite</b>
            <small>Tableau de bord</small>
          </span>
        </div>
        <label>
          <span>E-mail</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          <span>Mot de passe</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {msg && <p className={msg.ok ? 'db-ok' : 'db-error'}>{msg.text}</p>}
        <button type="submit" className="db-btn is-gold db-login-submit" disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
        <button type="button" className="db-login-link" onClick={reset}>
          Mot de passe oublié ?
        </button>
        <Link to="/" className="db-login-link">
          ← Retour à l’application
        </Link>
      </form>
    </main>
  )
}
