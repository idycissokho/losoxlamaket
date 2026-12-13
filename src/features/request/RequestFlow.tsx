// Demande guidée en cercle (CLAUDE.md §5.1, §7.2) : Marque → Modèle → Pièce → Photo/voix → Envoyer.
// La tuile choisie glisse vers le centre (layoutId) ; l'anneau or se remplit à chaque étape.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { getModel, useBrands, useModels, useParts, type Model } from '../../lib/catalog'
import { compressImage } from '../../lib/image'
import { PART_LABELS } from '../../lib/parts'
import { p, type PhraseKey } from '../../lib/phrases'
import type { Recording } from '../../lib/recorder'
import { createRequest } from '../../lib/requests'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge, type Brand } from '../../components/BrandBadge'
import { Circle } from '../../components/Circle'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { PhoneSilhouette } from '../../components/PhoneSilhouette'
import { VoiceNote } from '../../components/VoiceNote'
import { IconBack, IconBolt, IconCamera, IconCheck, IconClose, IconPhone } from '../../components/icons'
import { screen, spring } from '../../motion/variants'
import './request.css'

type Step = 'brand' | 'model' | 'part' | 'send'
const STEPS: Step[] = ['brand', 'model', 'part', 'send']
const STEP_PHRASE: Record<Step, PhraseKey> = {
  brand: 'choisir_marque',
  model: 'choisir_modele',
  part: 'choisir_piece',
  send: 'ajouter_infos',
}
const OTHER_BRAND: Brand = { id: 'other', name: '?', color: '#6B5A45' }
const RING_MAX = 8

/** Modèle choisi : du catalogue, ou « Autre / je ne sais pas » (la photo suffit, §8). */
type ModelChoice = { id: string | null; name: string; camera: string | null }

export function RequestFlow() {
  const { user, profile } = useSession()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { brands } = useBrands()
  const parts = useParts()

  // Marque venue de l'accueil (?brandId=…) : on démarre directement au choix du modèle.
  const [step, setStep] = useState<Step>(() => (params.get('brandId') && !params.get('modelId') ? 'model' : 'brand'))
  const [brandId, setBrandId] = useState<string | null>(() => params.get('brandId'))
  const brand = brandId === 'other' ? OTHER_BRAND : (brands.find((b) => b.id === brandId) ?? null)
  const [model, setModel] = useState<ModelChoice | null>(null)
  const [partId, setPartId] = useState<string | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [voice, setVoice] = useState<Recording | null>(null)
  const [sending, setSending] = useState(false)
  const [sentId, setSentId] = useState<string | null>(null)

  // Pré-remplissage depuis l'identification photo (?modelId=…&partId=…) ou une marque de l'accueil (?brandId=…).
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current) return
    prefilled.current = true
    const modelId = params.get('modelId')
    const part = params.get('partId')
    if (modelId) {
      void getModel(modelId).then((m) => {
        if (!m) return
        setBrandId(m.brandId)
        setModel({ id: m.id, name: m.name, camera: m.camera })
        if (part) setPartId(part)
        setStep(part ? 'send' : 'part')
      })
    }
  }, [params])

  const idx = STEPS.indexOf(step)
  const progress = sentId ? 1 : idx / STEPS.length
  const goBack = () => (idx > 0 ? setStep(STEPS[idx - 1]) : nav('/'))

  const chooseBrand = (b: Brand) => {
    void playSound('tap')
    setBrandId(b.id)
    setModel(b.id === 'other' ? { id: null, name: 'Autre', camera: null } : null)
    setStep(b.id === 'other' ? 'part' : 'model')
  }
  const chooseModel = (m: ModelChoice) => {
    void playSound('tap')
    setModel(m)
    setStep('part')
  }
  const choosePart = (id: string) => {
    void playSound('tap')
    setPartId(id)
    setStep('send')
  }

  async function send() {
    if (!user || !profile || !brand || !model || !partId) return
    setSending(true)
    try {
      const id = await createRequest({
        repairerUid: user.uid,
        repairerName: profile.name,
        repairerPlace: profile.place,
        brandId: brand.id,
        modelId: model.id,
        modelName: model.name,
        partId,
        photo,
        voice,
      })
      setSentId(id)
      void announce([p('envoyee'), { tech: PART_LABELS[partId] ?? partId }, { tech: model.name }], { alarm: 'success' })
      setTimeout(() => nav(`/demandes/${id}`, { replace: true }), 1100)
    } catch (e) {
      console.error('[request] envoi', e)
      setSending(false)
      void announce([p('erreur')], { alarm: 'error' })
    }
  }

  return (
    <>
      <Header />
      <main className="screen request-flow">
        <div className="step-head">
          <button type="button" className="btn btn-icon" aria-label="Retour" onClick={goBack} disabled={sending}>
            <IconBack />
          </button>
          <Breadcrumb brand={brand} model={model} partId={partId} />
          <AudioHint segments={[STEP_PHRASE[step]]} />
        </div>

        <LayoutGroup>
          <AnimatePresence mode="wait">
            {step === 'brand' && (
              <motion.div key="brand" variants={screen} initial="initial" animate="animate" exit="exit">
                <Circle
                  progress={progress}
                  center={<CenterBadge label="Marque" icon={<IconPhone size={44} />} />}
                  items={[...brands, OTHER_BRAND].map((b) => ({
                    id: b.id,
                    node: (
                      <motion.div layoutId={`brand-${b.id}`}>
                        <BrandBadge brand={b} size={64} onClick={() => chooseBrand(b)} />
                      </motion.div>
                    ),
                  }))}
                />
              </motion.div>
            )}

            {step === 'model' && brand && (
              <motion.div key="model" variants={screen} initial="initial" animate="animate" exit="exit">
                <ModelStep brand={brand} progress={progress} onChoose={chooseModel} />
              </motion.div>
            )}

            {step === 'part' && model && (
              <motion.div key="part" variants={screen} initial="initial" animate="animate" exit="exit">
                <Circle
                  progress={progress}
                  center={
                    <motion.div layoutId={`model-${model.id ?? 'other'}`} className="center-model">
                      <PhoneSilhouette camera={model.camera} size={96} />
                      <span>{model.name}</span>
                    </motion.div>
                  }
                  items={parts.map((pt) => ({
                    id: pt.id,
                    node: (
                      <motion.button
                        type="button"
                        layoutId={`part-${pt.id}`}
                        className={`part-tile${pt.id === partId ? ' is-selected' : ''}`}
                        whileTap={{ scale: 0.94 }}
                        transition={spring}
                        onClick={() => choosePart(pt.id)}
                        aria-label={PART_LABELS[pt.id] ?? pt.name}
                      >
                        <PartIcon part={pt.id} size={34} />
                        <span>{PART_LABELS[pt.id] ?? pt.name}</span>
                      </motion.button>
                    ),
                  }))}
                />
              </motion.div>
            )}

            {step === 'send' && model && partId && !sentId && (
              <motion.div
                key="send"
                variants={screen}
                initial="initial"
                animate="animate"
                exit={{ opacity: 0, y: -260, scale: 0.4, transition: { duration: 0.42, ease: [0.4, 0, 1, 1] } }}
                className="send-step"
              >
                <div className="card summary-card">
                  <motion.div layoutId={`model-${model.id ?? 'other'}`} className="summary-model">
                    <PhoneSilhouette camera={model.camera} size={88} />
                  </motion.div>
                  <div className="summary-text">
                    <div className="summary-name">{model.name}</div>
                    <motion.div layoutId={`part-${partId}`} className="summary-part">
                      <PartIcon part={partId} size={30} /> {PART_LABELS[partId] ?? partId}
                    </motion.div>
                  </div>
                </div>
                <div className="extras">
                  <PhotoAttach value={photo} onChange={setPhoto} />
                  <VoiceNote value={voice} onChange={setVoice} />
                </div>
                <motion.button
                  type="button"
                  className="btn btn-primary btn-wide send-btn shimmer"
                  whileTap={{ scale: 0.95 }}
                  transition={spring}
                  onClick={send}
                  disabled={sending}
                >
                  {sending ? (
                    <span className="dots">
                      <span />
                      <span />
                      <span />
                    </span>
                  ) : (
                    <>
                      <IconBolt size={28} /> Envoyer
                    </>
                  )}
                </motion.button>
              </motion.div>
            )}

            {sentId && (
              <motion.div
                key="sent"
                className="sent"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={spring}
              >
                <svg viewBox="0 0 52 52" width="120" height="120" aria-hidden="true">
                  <circle cx="26" cy="26" r="24" fill="var(--ok)" />
                  <motion.path
                    d="M15 27l7 7 15-16"
                    fill="none"
                    stroke="var(--white)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.3, delay: 0.1 }}
                  />
                </svg>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </main>
    </>
  )
}

function CenterBadge({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <div className="center-btn center-static" aria-hidden="true">
      <span className="halo" />
      {icon}
      {label}
    </div>
  )
}

function Breadcrumb({ brand, model, partId }: { brand: Brand | null; model: ModelChoice | null; partId: string | null }) {
  return (
    <div className="breadcrumb" aria-label="Choix">
      {brand && (
        <span className="crumb" style={{ ['--brand' as string]: brand.color }}>
          {brand.name}
        </span>
      )}
      {model && brand?.id !== 'other' && <span className="crumb-text">{model.name}</span>}
      {partId && (
        <span className="crumb-text">
          <PartIcon part={partId} size={20} />
        </span>
      )}
    </div>
  )
}

function ModelStep({ brand, progress, onChoose }: { brand: Brand; progress: number; onChoose: (m: ModelChoice) => void }) {
  const { models, loading } = useModels(brand.id)
  const [all, setAll] = useState(false)
  const toChoice = (m: Model): ModelChoice => ({ id: m.id, name: m.name, camera: m.camera })
  const tile = (m: Model, size = 52) => (
    <motion.button
      type="button"
      layoutId={`model-${m.id}`}
      className="model-tile"
      whileTap={{ scale: 0.94 }}
      transition={spring}
      onClick={() => onChoose(toChoice(m))}
    >
      <PhoneSilhouette camera={m.camera} size={size} />
      <span>{m.name.replace(/^iPhone /, '')}</span>
    </motion.button>
  )
  if (loading) {
    return (
      <div className="dots">
        <span />
        <span />
        <span />
      </div>
    )
  }
  return (
    <>
      <Circle
        progress={progress}
        center={
          <motion.div layoutId={`brand-${brand.id}`}>
            <BrandBadge brand={brand} size={112} />
          </motion.div>
        }
        items={models.slice(0, RING_MAX).map((m) => ({ id: m.id, node: tile(m) }))}
      />
      <div className="model-actions">
        {models.length > RING_MAX && (
          <button type="button" className="btn" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? <IconClose size={22} /> : '+'} {all ? '' : models.length - RING_MAX}
          </button>
        )}
        <button type="button" className="btn" onClick={() => onChoose({ id: null, name: `${brand.name} ?`, camera: null })}>
          ? Autre
        </button>
      </div>
      <AnimatePresence>
        {all && (
          <motion.div className="model-grid" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}>
            {models.slice(RING_MAX).map((m) => (
              <div key={m.id}>{tile(m, 60)}</div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function PhotoAttach({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const onFile = async (f?: File) => {
    if (!f) return
    try {
      const blob = await compressImage(f)
      onChange(blob)
      setPreview(URL.createObjectURL(blob))
      void playSound('success')
    } catch (e) {
      console.error('[request] photo', e)
      void playSound('error')
    }
  }
  return (
    <div className="photo-attach">
      <motion.button
        type="button"
        className="btn btn-icon photo-btn"
        whileTap={{ scale: 0.9 }}
        aria-label="Photo"
        onClick={() => input.current?.click()}
      >
        {preview && value ? <img src={preview} alt="" /> : <IconCamera size={30} />}
        {value && (
          <span className="photo-ok">
            <IconCheck size={14} />
          </span>
        )}
      </motion.button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  )
}
