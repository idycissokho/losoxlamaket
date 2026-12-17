// Demande guidée en cercle (CLAUDE.md §5.1, §7.2) : Marque → Modèle → Pièce → Photo/voix → Envoyer.
// La tuile choisie glisse vers le centre (layoutId) ; l'anneau or se remplit à chaque étape.
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../../app/session'
import { announce } from '../../lib/audio'
import { getModel, useBrands, useModels, useParts, type Model, type Part } from '../../lib/catalog'
import { compressImage } from '../../lib/image'
import { partLabel } from '../../lib/parts'
import { p, type PhraseKey } from '../../lib/phrases'
import type { Recording } from '../../lib/recorder'
import { createRequest, OTHER_PART, type Audience, type WantedQuality } from '../../lib/requests'
import { useOnlineCount } from '../../lib/presence'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge, type Brand } from '../../components/BrandBadge'
import { Circle } from '../../components/Circle'
import { PartPhoto } from '../../components/PartPhoto'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { ModelPhoto } from '../../components/ModelPhoto'
import { VoiceNote } from '../../components/VoiceNote'
import { IconBack, IconBolt, IconCamera, IconCheck, IconPhone, IconRepairer, IconSeller } from '../../components/icons'
import { screen, spring } from '../../motion/variants'
import { ModelCarousel, type CarouselItem } from './ModelCarousel'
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

/** Modèle choisi : du catalogue, ou « Autre / je ne sais pas » (la photo suffit, §8). */
type ModelChoice = { id: string | null; name: string; camera: string | null; photo?: string | null }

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
  const [quality, setQuality] = useState<WantedQuality>('any')
  // À qui : les boutiquiers par défaut, ou les autres réparateurs (décision du porteur, déc. 2026).
  const [audience, setAudience] = useState<Audience>('sellers')
  // « Autre pièce » (hors catalogue) : son nom, tapé au récapitulatif.
  const [partName, setPartName] = useState('')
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
        setModel({ id: m.id, name: m.name, camera: m.camera, photo: m.photo })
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
    // D'abord rendre la case choisie avec son layoutId, puis changer d'écran : la photo part de là.
    flushSync(() => setPartId(id))
    setStep('send')
  }

  async function send() {
    if (!user || !profile || !brand || !model || !partId) return
    if (partId === OTHER_PART && !partName.trim()) return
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
        partName: partId === OTHER_PART ? partName : null,
        audience,
        quality,
        photo,
        voice,
      })
      setSentId(id)
      void announce([p('envoyee'), { tech: partLabel(partId, partName) }, { tech: model.name }], { alarm: 'success' })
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
          <Breadcrumb brand={brand} partId={partId} />
          <AudioHint segments={[STEP_PHRASE[step]]} />
        </div>

        <LayoutGroup>
          {/* popLayout : le nouvel écran entre pendant que l'ancien sort (plus rapide, et un toucher pendant
              l'entrée d'un écran ne peut plus bloquer le parcours comme avec mode="wait"). */}
          <AnimatePresence mode="popLayout">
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
                <PartStep model={model} parts={parts} selected={partId} progress={progress} onChoose={choosePart} />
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
                <SendStep
                  brandId={brandId}
                  model={model}
                  partId={partId}
                  partPhoto={parts.find((pt) => pt.id === partId)?.photo}
                  progress={progress}
                  quality={quality}
                  onQuality={setQuality}
                  audience={audience}
                  onAudience={setAudience}
                  partName={partName}
                  onPartName={setPartName}
                  photo={photo}
                  onPhoto={setPhoto}
                  voice={voice}
                  onVoice={setVoice}
                  sending={sending}
                  onSend={send}
                />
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

// Le nom du modèle n'y figure plus : la carte du modèle et le récapitulatif l'affichent en grand.
function Breadcrumb({ brand, partId }: { brand: Brand | null; partId: string | null }) {
  return (
    <div className="breadcrumb" aria-label="Choix">
      {brand && (
        <span className="crumb" style={{ ['--brand' as string]: brand.color }}>
          {brand.name}
        </span>
      )}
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
  // Les plus demandés d'abord (§8) ; « Autre / je ne sais pas » en dernier : la photo suffira.
  const items = useMemo<CarouselItem[]>(
    () => [
      ...models.map((m: Model) => ({
        id: m.id,
        name: m.name,
        sub: m.releaseYear ? String(m.releaseYear) : undefined,
        photo: m.photo,
        camera: m.camera,
        layoutId: `model-${m.id}`,
      })),
      { id: 'other', name: '?', camera: null, layoutId: 'model-other' },
    ],
    [models],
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
  const choose = (it: CarouselItem) =>
    onChoose(
      it.id === 'other'
        ? { id: null, name: `${brand.name} ?`, camera: null }
        : { id: it.id, name: it.name, camera: it.camera ?? null, photo: it.photo },
    )
  return (
    <div className="model-step">
      <StepBar progress={progress} />
      <ModelCarousel items={items} onChoose={choose} />
    </div>
  )
}

function StepBar({ progress }: { progress: number }) {
  return (
    <div className="step-bar" aria-hidden="true">
      <span style={{ transform: `scaleX(${Math.max(progress, 0.08)})` }} />
    </div>
  )
}

/** Choix de la pièce : le modèle choisi en haut (arrivé par transition héros), grille de 2 colonnes de grandes photos. */
function PartStep({
  model,
  parts,
  selected,
  progress,
  onChoose,
}: {
  model: ModelChoice
  parts: Part[]
  selected: string | null
  progress: number
  onChoose: (id: string) => void
}) {
  return (
    <div className="part-step">
      <StepBar progress={progress} />
      <div className="chosen-model">
        <motion.div layoutId={`model-${model.id ?? 'other'}`} className="chosen-model-photo">
          <ModelPhoto photo={model.photo} camera={model.camera} size={88} eager />
        </motion.div>
        <span className="chosen-model-name">{model.name}</span>
      </div>
      <div className="part-grid" role="list">
        {parts.map((pt, i) => {
          const label = partLabel(pt.id)
          return (
            <button
              key={pt.id}
              type="button"
              role="listitem"
              className="part-cell"
              style={{ ['--i' as string]: Math.min(i, 8) }}
              onClick={() => onChoose(pt.id)}
              aria-label={label}
            >
              {/* layoutId sur la seule pièce choisie (posée juste avant le changement d'écran). */}
              {pt.id === selected ? (
                <motion.span layoutId={`part-${pt.id}`} className="part-cell-photo">
                  <PartPhoto partId={pt.id} photo={pt.photo} size={76} />
                </motion.span>
              ) : (
                <span className="part-cell-photo">
                  <PartPhoto partId={pt.id} photo={pt.photo} size={76} />
                </span>
              )}
              <span className="part-cell-label">{label}</span>
            </button>
          )
        })}
        {/* Pièce absente de l'appli (ex. sensor d'iPhone 16) : on tape son nom au récapitulatif. */}
        <button
          type="button"
          role="listitem"
          className="part-cell part-cell-other"
          style={{ ['--i' as string]: Math.min(parts.length, 8) }}
          onClick={() => onChoose(OTHER_PART)}
          aria-label="Autre pièce"
        >
          {selected === OTHER_PART ? (
            <motion.span layoutId={`part-${OTHER_PART}`} className="part-cell-photo">
              <PartPhoto partId={OTHER_PART} size={76} />
            </motion.span>
          ) : (
            <span className="part-cell-photo">
              <PartPhoto partId={OTHER_PART} size={76} />
            </span>
          )}
          <span className="part-cell-label">Autre pièce</span>
        </button>
      </div>
    </div>
  )
}

const QUALITIES: { id: WantedQuality; icon: string; label: string }[] = [
  { id: 'original', icon: '★', label: 'Original' },
  { id: 'copie', icon: '☆', label: 'Copie' },
  { id: 'any', icon: '★☆', label: 'Les deux' },
]

function recapPhotoHeight(): number {
  if (typeof window === 'undefined') return 200
  return Math.round(Math.min(260, Math.max(160, window.innerHeight * 0.26)))
}

/** Récapitulatif : grande photo du téléphone avec la pièce devant, 3 pastilles de qualité, un seul bouton doré. */
function SendStep({
  brandId,
  model,
  partId,
  partPhoto,
  progress,
  quality,
  onQuality,
  audience,
  onAudience,
  partName: typedName,
  onPartName,
  photo,
  onPhoto,
  voice,
  onVoice,
  sending,
  onSend,
}: {
  brandId: string | null
  model: ModelChoice
  partId: string
  partPhoto?: string | null
  progress: number
  quality: WantedQuality
  onQuality: (q: WantedQuality) => void
  audience: Audience
  onAudience: (a: Audience) => void
  partName: string
  onPartName: (v: string) => void
  photo: Blob | null
  onPhoto: (b: Blob | null) => void
  voice: Recording | null
  onVoice: (r: Recording | null) => void
  sending: boolean
  onSend: () => void
}) {
  const [h] = useState(recapPhotoHeight)
  const other = partId === OTHER_PART
  const partName = other ? typedName.trim() || 'Autre pièce' : partLabel(partId)
  const missingName = other && !typedName.trim()
  return (
    <>
      <StepBar progress={progress} />
      <div className="recap-visual">
        <div className="recap-side">
          <PhotoAttach value={photo} onChange={onPhoto} />
        </div>
        <div className="recap-phone">
          <motion.div layoutId={`model-${model.id ?? 'other'}`} className="recap-model">
            <ModelPhoto photo={model.photo} camera={model.camera} size={h} eager />
          </motion.div>
          <motion.div layoutId={`part-${partId}`} className="recap-part">
            <PartPhoto partId={partId} photo={partPhoto} size={Math.round(h * 0.36)} />
          </motion.div>
        </div>
        <div className="recap-side">
          <VoiceNote value={voice} onChange={onVoice} />
        </div>
      </div>
      <div className="recap-names">
        <span className="recap-model-name">{model.name}</span>
        <span className="recap-part-name">{partName}</span>
      </div>
      {other && (
        <label className={`part-name-field${missingName ? ' is-missing' : ''}`}>
          <PartIcon part={OTHER_PART} size={26} />
          <input
            type="text"
            value={typedName}
            maxLength={40}
            placeholder="Nom de la pièce"
            aria-label="Nom de la pièce"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onPartName(e.target.value)}
          />
          <AudioHint segments={[p('nom_piece')]} auto={false} />
        </label>
      )}
      <div className="recap-quality" role="radiogroup" aria-label="Qualité">
        {QUALITIES.map((q) => (
          <button
            key={q.id}
            type="button"
            role="radio"
            aria-checked={quality === q.id}
            className={`quality-pill${quality === q.id ? ' is-selected' : ''}`}
            onClick={() => {
              void playSound('tap')
              onQuality(q.id)
            }}
          >
            <span className="quality-pill-icon" aria-hidden="true">
              {quality === q.id ? <IconCheck size={18} /> : q.icon}
            </span>
            {q.label}
          </button>
        ))}
        <AudioHint segments={[p('qualite')]} auto={false} />
      </div>
      {/* À qui demander : boutiquiers (défaut) ou réparateurs, avec combien sont en ligne. */}
      <AudiencePick value={audience} onChange={onAudience} brandId={brandId} />
      <motion.button
        type="button"
        className="btn btn-primary btn-wide send-btn shimmer"
        whileTap={{ scale: 0.95 }}
        transition={spring}
        onClick={onSend}
        disabled={sending || missingName}
      >
        {sending ? (
          <span className="dots">
            <span />
            <span />
            <span />
          </span>
        ) : (
          <>
            <IconBolt size={28} /> Demander
          </>
        )}
      </motion.button>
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

/** « Demander à » : deux grandes tuiles, une seule choisie (boutiquiers OU réparateurs, jamais les deux). */
function AudiencePick({ value, onChange, brandId }: { value: Audience; onChange: (a: Audience) => void; brandId: string | null }) {
  const sellers = useOnlineCount('seller', brandId)
  const repairers = useOnlineCount('repairer')
  const tiles: { id: Audience; label: string; icon: React.ReactNode; n: number | null }[] = [
    { id: 'sellers', label: 'Boutiquiers', icon: <IconSeller size={30} />, n: sellers },
    { id: 'repairers', label: 'Réparateurs', icon: <IconRepairer size={30} />, n: repairers },
  ]
  return (
    <div className="audience-pick" role="radiogroup" aria-label="Demander à">
      {tiles.map((t) => (
        <motion.button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={value === t.id}
          className={`audience-tile is-${t.id}${value === t.id ? ' is-selected' : ''}`}
          whileTap={{ scale: 0.94 }}
          transition={spring}
          onClick={() => {
            void playSound('tap')
            onChange(t.id)
          }}
        >
          {value === t.id && (
            <span className="audience-check" aria-hidden="true">
              <IconCheck size={14} />
            </span>
          )}
          {t.icon}
          <span className="audience-label">{t.label}</span>
          {t.n !== null && (
            <span className={`audience-n${t.n === 0 ? ' is-none' : ''}`}>
              <span className={`online-dot${t.n ? ' is-live' : ''}`} aria-hidden="true" /> {t.n}
            </span>
          )}
        </motion.button>
      ))}
      <AudioHint segments={[p('demander_a')]} auto={false} />
    </div>
  )
}
