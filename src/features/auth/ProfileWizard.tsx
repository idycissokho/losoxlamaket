// Profil, une seule fois : rôle → nom (+ nom à voix haute) → photo → place → marques / parrain.
import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { uploadMedia } from '../../lib/api'
import { autoApproveCouriers } from '../../lib/appConfig'
import { db } from '../../lib/firebase'
import { announce } from '../../lib/audio'
import { p, type PhraseKey } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { compressImage } from '../../lib/image'
import { recordFor, type Recording } from '../../lib/recorder'
import { VOICE_ENABLED } from '../../lib/features'
import { useBrands } from '../../lib/catalog'
import type { Role, UserProfile } from '../../lib/types'
import { useSession } from '../../app/session'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Header } from '../../components/Header'
import { NumPad } from '../../components/NumPad'
import {
  IconCamera,
  IconCheck,
  IconCourier,
  IconGallery,
  IconMic,
  IconPlace,
  IconRepairer,
  IconSeller,
  IconPlay,
  IconUser,
} from '../../components/icons'
import { cascade, listItem, screen, spring } from '../../motion/variants'
import { formatPhone } from '../../lib/format'

type Step = 'role' | 'name' | 'photo' | 'place' | 'brands' | 'sponsor'

const ROLES: { role: Exclude<Role, 'admin'>; label: string; Icon: typeof IconRepairer; color: string }[] = [
  { role: 'repairer', label: 'Réparateur', Icon: IconRepairer, color: 'var(--move)' },
  { role: 'seller', label: 'Boutiquier', Icon: IconSeller, color: 'var(--ok)' },
  { role: 'courier', label: 'Coursier', Icon: IconCourier, color: 'var(--wait)' },
]

export function ProfileWizard() {
  const { user } = useSession()
  const nav = useNavigate()
  const [step, setStep] = useState<Step>('role')
  const [role, setRole] = useState<Exclude<Role, 'admin'> | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [voice, setVoice] = useState<Recording | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [place, setPlace] = useState('')
  const [brands, setBrands] = useState<string[]>([])
  const [sponsor, setSponsor] = useState('')
  const [saving, setSaving] = useState(false)

  const steps: Step[] = [
    'role',
    'name',
    'photo',
    'place',
    ...(role === 'seller' ? ['brands' as const] : role === 'courier' ? ['sponsor' as const] : []),
  ]
  const idx = steps.indexOf(step)
  const next = () => {
    void playSound('success')
    if (idx < steps.length - 1) setStep(steps[idx + 1])
    else void save()
  }
  const back = () => idx > 0 && setStep(steps[idx - 1])

  async function save() {
    if (!user || !role) return
    setSaving(true)
    try {
      let photoUrl: string | undefined
      if (photo) {
        photoUrl = await uploadMedia(`avatars/${user.uid}`, photo, 'image/jpeg')
      }
      if (voice) {
        await uploadMedia(`audio/noms/${user.uid}`, voice.blob, voice.blob.type || 'audio/webm')
      }
      const courierStatus = role === 'courier' && (await autoApproveCouriers()) ? 'active' : 'pending'
      const profile: UserProfile = {
        role,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        phone: user.phoneNumber ?? '',
        place,
        hasVoiceName: !!voice,
        ...(photoUrl && { photoUrl }),
        ...(role === 'seller' && { brands }),
        ...(role === 'courier' && {
          courier: { status: courierStatus, sponsorPhone: `+221${sponsor}`, available: false },
        }),
        createdAt: serverTimestamp(),
      }
      await setDoc(doc(db, 'users', user.uid), profile)
      void announce([p('pare')], { alarm: 'delivered' })
      nav('/', { replace: true })
    } catch (e) {
      console.error('[profil] enregistrement', e)
      void announce([p('erreur')], { alarm: 'error' })
      setSaving(false)
    }
  }

  const canNext: Record<Step, boolean> = {
    role: !!role,
    name: firstName.trim().length > 0,
    photo: role !== 'courier' || !!photo,
    place: place.length > 0,
    brands: brands.length > 0,
    sponsor: sponsor.length === 9,
  }

  return (
    <>
      <Header />
      <div className="wizard-progress" aria-label={`Étape ${idx + 1} sur ${steps.length}`}>
        {steps.map((s, i) => (
          <span key={s} className={i <= idx ? 'is-done' : ''} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.main key={step} className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
          {step === 'role' && (
            <StepHead icon={<IconUser size={40} />} title="Métier" phrase="role">
              <motion.div className="role-grid" variants={cascade} initial="initial" animate="animate">
                {ROLES.map(({ role: r, label, Icon, color }) => (
                  <motion.button
                    key={r}
                    type="button"
                    variants={listItem}
                    whileTap={{ scale: 0.94 }}
                    transition={spring}
                    className={`role-tile${role === r ? ' is-selected' : ''}`}
                    style={{ ['--role' as string]: color }}
                    aria-pressed={role === r}
                    onClick={() => {
                      setRole(r)
                      void playSound('tap')
                    }}
                  >
                    <Icon size={56} />
                    <span>{label}</span>
                    {role === r && (
                      <span className="tile-check">
                        <IconCheck size={20} />
                      </span>
                    )}
                  </motion.button>
                ))}
              </motion.div>
            </StepHead>
          )}

          {step === 'name' && (
            <StepHead icon={<IconUser size={40} />} title="Nom" phrase="nom">
              <input
                className="field"
                placeholder="Prénom"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                maxLength={40}
                aria-label="Prénom"
              />
              <input
                className="field"
                placeholder="Nom"
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                maxLength={40}
                aria-label="Nom"
              />
              {VOICE_ENABLED && <VoiceNameRecorder value={voice} onChange={setVoice} />}
            </StepHead>
          )}

          {step === 'photo' && (
            <StepHead icon={<IconCamera size={40} />} title="Photo" phrase={role === 'courier' ? p('photo_coursier') : p('photo')}>
              <PhotoPicker value={photo} onChange={setPhoto} required={role === 'courier'} />
            </StepHead>
          )}

          {step === 'place' && (
            <StepHead icon={<IconPlace size={40} />} title="Place" phrase="place">
              <div className="place-display" aria-live="polite">
                <span className="label">Place</span>
                <span className="place-num">{place || '—'}</span>
              </div>
              <NumPad value={place} onChange={setPlace} maxLength={4} />
            </StepHead>
          )}

          {step === 'brands' && <BrandsStep value={brands} onChange={setBrands} />}

          {step === 'sponsor' && (
            <StepHead icon={<IconUser size={40} />} title="Parrain" phrase="parrain">
              <div className="phone-display">
                <span className="phone-prefix">+221</span>
                <span className="phone-digits">{formatPhone(sponsor) || <span className="placeholder">7X XXX XX XX</span>}</span>
              </div>
              <NumPad value={sponsor} onChange={setSponsor} maxLength={9} />
            </StepHead>
          )}

          <div className="wizard-nav">
            {idx > 0 && (
              <button type="button" className="btn" onClick={back} disabled={saving}>
                Retour
              </button>
            )}
            <motion.button
              type="button"
              className="btn btn-primary wizard-next"
              whileTap={{ scale: 0.95 }}
              disabled={!canNext[step] || saving}
              onClick={next}
            >
              {saving ? (
                <span className="dots">
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                <>
                  <IconCheck size={26} /> OK
                </>
              )}
            </motion.button>
          </div>
        </motion.main>
      </AnimatePresence>
    </>
  )
}

function StepHead({ icon, title, phrase, children }: { icon: ReactNode; title: string; phrase: PhraseKey; children: ReactNode }) {
  return (
    <>
      <div className="step-head">
        <span className="gold-text">{icon}</span>
        <h1 className="title">{title}</h1>
        <AudioHint segments={[phrase]} />
      </div>
      {children}
    </>
  )
}

/** Enregistrement du nom à voix haute (2 s), rejoué dans les annonces wolof. */
function VoiceNameRecorder({ value, onChange }: { value: Recording | null; onChange: (r: Recording | null) => void }) {
  const [recording, setRecording] = useState(false)
  const [denied, setDenied] = useState(false)
  const start = async () => {
    try {
      await announce([p('enreg_nom')])
      const rec = await recordFor(2000, () => setRecording(true))
      onChange(rec)
      void playSound('success')
    } catch (e) {
      console.error('[profil] micro', e)
      setDenied(true)
      void playSound('error')
    } finally {
      setRecording(false)
    }
  }
  return (
    <div className="card voice-rec">
      <motion.button
        type="button"
        className={`btn btn-icon mic-btn${recording ? ' is-recording alarm-pulse' : ''}`}
        aria-label="Dire mon nom"
        whileTap={{ scale: 0.9 }}
        onClick={start}
        disabled={recording}
      >
        <IconMic size={30} />
      </motion.button>
      {recording && (
        <div className="rec-bar" aria-hidden="true">
          <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 2, ease: 'linear' }} />
        </div>
      )}
      {!recording && value && (
        <button type="button" className="btn btn-icon" aria-label="Écouter" onClick={() => void new Audio(value.url).play()}>
          <IconPlay size={26} className="gold-text" />
        </button>
      )}
      {!recording && value && <IconCheck size={28} className="ok-text" />}
      {denied && <span className="label no-text">Micro ✕</span>}
    </div>
  )
}

function PhotoPicker({ value, onChange, required }: { value: Blob | null; onChange: (b: Blob) => void; required: boolean }) {
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(value ? URL.createObjectURL(value) : null)
  const onFile = async (f?: File) => {
    if (!f) return
    try {
      const blob = await compressImage(f, { maxSide: 512 })
      onChange(blob)
      setPreview(URL.createObjectURL(blob))
      void playSound('success')
    } catch (e) {
      console.error('[profil] photo', e)
      void playSound('error')
    }
  }
  return (
    <div className="photo-picker">
      <div className={`avatar-big${required && !value ? ' is-required' : ''}`}>
        {preview ? <img src={preview} alt="" /> : <IconUser size={72} />}
      </div>
      <div className="photo-actions">
        <motion.button type="button" className="btn btn-primary" whileTap={{ scale: 0.95 }} onClick={() => camRef.current?.click()}>
          <IconCamera size={28} />
        </motion.button>
        <motion.button
          type="button"
          className="btn"
          whileTap={{ scale: 0.95 }}
          onClick={() => galRef.current?.click()}
          aria-label="Galerie"
        >
          <IconGallery size={28} />
        </motion.button>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  )
}

function BrandsStep({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { brands, loading } = useBrands()
  const toggle = (id: string) => {
    void playSound('tap')
    onChange(value.includes(id) ? value.filter((b) => b !== id) : [...value, id])
  }
  return (
    <StepHead icon={<IconSeller size={40} />} title="Marques" phrase="marques">
      {loading ? (
        <div className="dots">
          <span />
          <span />
          <span />
        </div>
      ) : (
        <motion.div className="brand-grid" variants={cascade} initial="initial" animate="animate">
          {brands.map((b) => (
            <motion.div key={b.id} variants={listItem}>
              <BrandBadge brand={b} size={84} selected={value.includes(b.id)} onClick={() => toggle(b.id)} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </StepHead>
  )
}
