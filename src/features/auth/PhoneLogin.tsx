// Connexion comme WhatsApp : numéro (+221 prérempli) → code à 6 chiffres.
// Phase de test (décision du porteur, déc. 2026) : pas de SMS, le serveur accepte le même code pour tous
// (loginMode « test ») ; sinon vrai code SMS de Firebase.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { FirebaseError } from 'firebase/app'
import { RecaptchaVerifier, signInWithCustomToken, signInWithPhoneNumber, type ConfirmationResult } from 'firebase/auth'
import { callable } from '../../lib/api'
import { auth, USE_EMULATORS } from '../../lib/firebase'
import { DevSmsCode } from './DevSmsCode'
import { announce } from '../../lib/audio'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { NumPad } from '../../components/NumPad'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { IconPhone } from '../../components/icons'
import { screen } from '../../motion/variants'
import { formatPhone } from '../../lib/format'

const PHONE_LEN = 9 // 7X XXX XX XX
const CODE_LEN = 6

const loginMode = callable<Record<string, never>, { mode: 'test' | 'sms' }>('loginMode')
const testLogin = callable<{ phone: string; code: string }, { token: string }>('testLogin')
/** Une seule question par visite ; lancée dès l'écran du numéro (réveille l'API qui dort). */
let modePromise: Promise<'test' | 'sms'> | null = null
const getMode = () => {
  modePromise ??= loginMode({})
    .then((r) => r.mode)
    .catch((e) => {
      modePromise = null
      throw e
    })
  return modePromise
}

export function PhoneLogin() {
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [confirm, setConfirm] = useState<ConfirmationResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // reCAPTCHA à usage unique : après un échec on en recrée un, sur un nouvel élément.
  const [captchaKey, setCaptchaKey] = useState(0)
  const verifier = useRef<RecaptchaVerifier | null>(null)

  useEffect(() => () => verifier.current?.clear(), [])
  useEffect(() => {
    getMode().catch(() => {})
  }, [])

  const sendCode = async () => {
    setBusy(true)
    setError(null)
    try {
      if ((await getMode()) === 'test') {
        // Phase de test : pas de SMS, on passe directement au code.
        setConfirm(null)
        setStep('code')
        void playSound('success')
        return
      }
      verifier.current ??= new RecaptchaVerifier(auth, `recaptcha-${captchaKey}`, { size: 'invisible' })
      const res = await signInWithPhoneNumber(auth, `+221${phone}`, verifier.current)
      setConfirm(res)
      setStep('code')
      void playSound('success')
    } catch (e) {
      console.error('[auth] envoi SMS', e)
      // Code affiché en petit : permet de diagnostiquer (quota SMS, offre Firebase, numéro refusé…).
      setError(e instanceof FirebaseError ? e.code.replace('auth/', '') : 'erreur')
      verifier.current?.clear()
      verifier.current = null
      setCaptchaKey((k) => k + 1)
      void announce([p('erreur')], { alarm: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header back="/" profile={false} />
      <div id={`recaptcha-${captchaKey}`} key={captchaKey} />
      <AnimatePresence mode="wait">
        {step === 'phone' ? (
          <motion.main key="phone" className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
            <div className="step-head">
              <IconPhone size={40} className="gold-text" />
              <h1 className="title">Numéro</h1>
              <AudioHint segments={[p('numero')]} />
            </div>
            <div className={`phone-display${error ? ' shake' : ''}`} aria-live="polite">
              <span className="phone-prefix">+221</span>
              <span className="phone-digits">{formatPhone(phone) || <span className="placeholder">7X XXX XX XX</span>}</span>
            </div>
            <NumPad
              value={phone}
              onChange={setPhone}
              maxLength={PHONE_LEN}
              canSubmit={phone.length === PHONE_LEN && !busy}
              onSubmit={sendCode}
            />
            {error && (
              <p className="login-error" role="alert">
                ⚠️ {error}
              </p>
            )}
            {busy && (
              <div className="dots" aria-label="Envoi">
                <span />
                <span />
                <span />
              </div>
            )}
          </motion.main>
        ) : (
          <CodeStep key="code" phone={phone} confirm={confirm} onBack={() => setStep('phone')} />
        )}
      </AnimatePresence>
    </>
  )
}

function CodeStep({ phone, confirm, onBack }: { phone: string; confirm: ConfirmationResult | null; onBack: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState(0)
  const nav = useNavigate()

  const verify = (value: string) => {
    if (busy) return
    setBusy(true)
    // Sans SMS (phase de test) : le serveur vérifie le code et renvoie un jeton de connexion.
    const signIn = confirm
      ? confirm.confirm(value)
      : testLogin({ phone: `+221${phone}`, code: value }).then(({ token }) => signInWithCustomToken(auth, token))
    signIn
      .then(() => {
        void playSound('success')
        nav('/', { replace: true })
      })
      .catch(() => {
        setWrong((n) => n + 1)
        setCode('')
        void announce([p('code_sms_ko')], { alarm: 'error' })
      })
      .finally(() => setBusy(false))
  }

  const onCode = (value: string) => {
    setCode(value)
    if (value.length === CODE_LEN) verify(value)
  }

  const onCodeRef = useRef(onCode)
  useEffect(() => {
    onCodeRef.current = onCode
  })

  // Lecture automatique du SMS (Android / Chrome, WebOTP).
  useEffect(() => {
    if (!('OTPCredential' in window)) return
    const ac = new AbortController()
    navigator.credentials
      .get({ otp: { transport: ['sms'] }, signal: ac.signal } as CredentialRequestOptions)
      .then((c) => {
        const otp = (c as unknown as { code?: string } | null)?.code
        if (otp) onCodeRef.current(otp.slice(0, CODE_LEN))
      })
      .catch(() => {})
    return () => ac.abort()
  }, [])

  return (
    <motion.main className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="step-head">
        <span className="sms-icon" aria-hidden="true">
          SMS
        </span>
        <h1 className="title">Code</h1>
        <AudioHint segments={[p('code_sms')]} />
      </div>
      <button type="button" className="btn phone-recall" onClick={onBack}>
        +221 {formatPhone(phone)}
      </button>
      <div key={wrong} className={`code-cells${wrong ? ' shake' : ''}`} aria-label="Code reçu">
        {Array.from({ length: CODE_LEN }, (_, i) => (
          <motion.span
            key={i}
            className={`code-cell${i === code.length ? ' is-current' : ''}`}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05, duration: 0.2 }}
          >
            {code[i] ?? ''}
          </motion.span>
        ))}
      </div>
      {import.meta.env.DEV && USE_EMULATORS && <DevSmsCode phone={phone} onUse={onCode} />}
      <NumPad value={code} onChange={onCode} maxLength={CODE_LEN} />
      {busy && (
        <div className="dots" aria-label="Vérification">
          <span />
          <span />
          <span />
        </div>
      )}
    </motion.main>
  )
}
