// Connexion par numéro + code secret à 4 chiffres (décision du porteur, déc. 2026 : pas de SMS pour le moment).
// Première fois : numéro → choisir un code → le confirmer → rôle et profil (ProfileWizard).
// Ensuite : numéro → code. Le pavé du code a ses chiffres mélangés à chaque affichage.
// Le serveur garde le code haché (backend/app/routes/pin_login.py) ; 5 codes faux → bloqué 15 min.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { FirebaseError } from 'firebase/app'
import { signInWithCustomToken } from 'firebase/auth'
import { callable, wakeApi } from '../../lib/api'
import { auth } from '../../lib/firebase'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { NumPad } from '../../components/NumPad'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { IconLock, IconPhone } from '../../components/icons'
import { screen } from '../../motion/variants'
import { formatPhone } from '../../lib/format'

const PHONE_LEN = 9 // 7X XXX XX XX
const PIN_LEN = 4

const phoneStatus = callable<{ phone: string }, { registered: boolean }>('phoneStatus')
const pinRegister = callable<{ phone: string; pin: string }, { token: string }>('pinRegister')
const pinLogin = callable<{ phone: string; pin: string }, { token: string }>('pinLogin')

type Step = 'phone' | 'pin' | 'create' | 'confirm'

/** Message court à afficher sous le code, selon la réponse du serveur. */
function messageOf(e: unknown): string {
  const code = e instanceof FirebaseError ? e.code : ''
  const msg = e instanceof FirebaseError ? e.message : ''
  if (code === 'functions/permission-denied' || code === 'functions/resource-exhausted') return msg
  if (code === 'functions/unavailable' || code === 'functions/deadline-exceeded') return 'Pas de connexion. Réessayez.'
  return 'Réessayez.'
}

export function PhoneLogin() {
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [firstPin, setFirstPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const nav = useNavigate()
  const e164 = `+221${phone}`

  // L'API gratuite s'endort : on la réveille pendant que l'utilisateur tape son numéro.
  useEffect(() => wakeApi(), [])

  const go = (next: Step) => {
    setMessage(null)
    setStep(next)
  }

  const checkPhone = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const { registered } = await phoneStatus({ phone: e164 })
      void playSound('tap')
      go(registered ? 'pin' : 'create')
    } catch (e) {
      setMessage(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const signIn = async (token: string) => {
    await signInWithCustomToken(auth, token)
    void playSound('success')
    // Pas encore de profil : la session ouvre le choix du rôle (ProfileWizard).
    nav('/', { replace: true })
  }

  const login = async (pin: string) => {
    setBusy(true)
    setMessage(null)
    try {
      await signIn((await pinLogin({ phone: e164, pin })).token)
    } catch (e) {
      // Code effacé par l'admin (oublié) : on en choisit un nouveau.
      if (e instanceof FirebaseError && e.code === 'functions/not-found') return go('create')
      setMessage(messageOf(e))
      void playSound('error')
    } finally {
      setBusy(false)
    }
  }

  const register = async (pin: string) => {
    if (pin !== firstPin) {
      void playSound('error')
      setFirstPin('')
      setStep('create')
      setMessage('Les deux codes sont différents. Recommencez.')
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      await signIn((await pinRegister({ phone: e164, pin })).token)
    } catch (e) {
      // Déjà un code (créé entre-temps sur un autre téléphone) : on le demande.
      if (e instanceof FirebaseError && e.code === 'functions/already-exists') return go('pin')
      setMessage(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header back={step === 'phone' ? '/' : undefined} />
      <AnimatePresence mode="wait">
        {step === 'phone' ? (
          <motion.main key="phone" className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
            <div className="step-head">
              <IconPhone size={40} className="gold-text" />
              <h1 className="title">Numéro</h1>
              <AudioHint segments={[p('numero')]} />
            </div>
            <div className="phone-display" aria-live="polite">
              <span className="phone-prefix">+221</span>
              <span className="phone-digits">{formatPhone(phone) || <span className="placeholder">7X XXX XX XX</span>}</span>
            </div>
            <NumPad
              value={phone}
              onChange={(v) => {
                setPhone(v)
                setMessage(null)
              }}
              maxLength={PHONE_LEN}
              canSubmit={phone.length === PHONE_LEN && !busy}
              onSubmit={checkPhone}
            />
            <Status busy={busy} message={message} />
          </motion.main>
        ) : (
          <PinStep
            key={step}
            title={step === 'pin' ? 'Votre code' : step === 'create' ? 'Choisissez un code' : 'Confirmez le code'}
            hint={step === 'create' ? '4 chiffres, gardez-le secret' : step === 'confirm' ? 'Tapez le même code' : undefined}
            phrase={step === 'pin' ? 'code_secret' : step === 'create' ? 'code_choisir' : 'code_confirmer'}
            phone={phone}
            busy={busy}
            message={message}
            onPhone={() => {
              setFirstPin('')
              go('phone')
            }}
            onDone={(pin) => {
              if (step === 'pin') return void login(pin)
              if (step === 'create') {
                setFirstPin(pin)
                return go('confirm')
              }
              void register(pin)
            }}
            forgot={step === 'pin'}
          />
        )}
      </AnimatePresence>
    </>
  )
}

function Status({ busy, message }: { busy: boolean; message: string | null }) {
  if (busy) {
    return (
      <div className="dots" aria-label="Patientez">
        <span />
        <span />
        <span />
      </div>
    )
  }
  return message ? (
    <p className="login-error" role="alert">
      {message}
    </p>
  ) : null
}

function PinStep({
  title,
  hint,
  phrase,
  phone,
  busy,
  message,
  onPhone,
  onDone,
  forgot,
}: {
  title: string
  hint?: string
  phrase: 'code_secret' | 'code_choisir' | 'code_confirmer'
  phone: string
  busy: boolean
  message: string | null
  onPhone: () => void
  onDone: (pin: string) => void
  forgot: boolean
}) {
  const [pin, setPin] = useState('')
  const [shake, setShake] = useState(0)
  // Un message (code faux…) vide les cases et secoue la rangée.
  const [seen, setSeen] = useState<string | null>(null)
  if (message !== seen) {
    setSeen(message)
    if (message) {
      setPin('')
      setShake((n) => n + 1)
    }
  }

  const onChange = (v: string) => {
    if (busy) return
    setPin(v)
    if (v.length === PIN_LEN) onDone(v)
  }

  return (
    <motion.main className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="step-head">
        <IconLock size={40} className="gold-text" />
        <h1 className="title">{title}</h1>
        <AudioHint segments={[p(phrase)]} />
      </div>
      <button type="button" className="btn phone-recall" onClick={onPhone}>
        +221 {formatPhone(phone)}
      </button>
      {hint && <p className="pin-hint">{hint}</p>}
      <div key={shake} className={`code-cells pin-cells${shake ? ' shake' : ''}`} aria-label={`${pin.length} chiffre(s) sur ${PIN_LEN}`}>
        {Array.from({ length: PIN_LEN }, (_, i) => (
          <motion.span
            key={i}
            className={`code-cell${i === pin.length ? ' is-current' : ''}`}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05, duration: 0.2 }}
          >
            {i < pin.length ? '●' : ''}
          </motion.span>
        ))}
      </div>
      <Status busy={busy} message={message} />
      <NumPad value={pin} onChange={onChange} maxLength={PIN_LEN} shuffle />
      {forgot && <p className="pin-hint">Code oublié ? Demandez à l’administrateur de l’effacer.</p>}
    </motion.main>
  )
}
