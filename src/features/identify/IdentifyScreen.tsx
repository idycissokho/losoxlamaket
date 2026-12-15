// Identifier un téléphone par photo (fonction phare, accessible sans compte) — CLAUDE.md §5.1, §9.
// L'agent propose 1 à 3 modèles ; c'est l'utilisateur qui confirme d'un toucher.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { FirebaseError } from 'firebase/app'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { compressImage } from '../../lib/image'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { PartIcon } from '../../components/PartIcon'
import { PART_LABELS } from '../../lib/parts'
import { PhoneSilhouette } from '../../components/PhoneSilhouette'
import { IconBolt, IconCamera, IconCheck, IconGallery } from '../../components/icons'
import { cascade, easeOut, listItem, screen, spring } from '../../motion/variants'
import { confirmIdentification, fileToBase64, identifyPhone, type Candidate, type IdentifyResponse } from './api'
import './identify.css'

/** En dessous : l'agent n'est « pas sûr », on insiste sur le choix. */
const SURE_THRESHOLD = 0.6

type State =
  | { kind: 'tips' }
  | { kind: 'analyzing'; preview: string }
  | { kind: 'result'; preview: string; data: IdentifyResponse }
  | { kind: 'error'; preview: string | null; tooMany: boolean }

export function IdentifyScreen() {
  const [state, setState] = useState<State>({ kind: 'tips' })
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  const pick = (from: 'camera' | 'gallery') => (from === 'camera' ? camRef : galRef).current?.click()
  // Venue de « Photo » / « Rechercher » (?camera=1) : l'appareil photo s'ouvre tout de suite, comme Google Lens.
  // Si le navigateur refuse (toucher trop ancien), l'écran des conseils reste là avec son gros bouton.
  const [params] = useSearchParams()
  const autoCamera = params.get('camera') === '1'
  useEffect(() => {
    if (autoCamera) camRef.current?.click()
  }, [autoCamera])

  async function onFile(file?: File) {
    if (!file) return
    let preview: string | null = null
    try {
      const blob = await compressImage(file)
      preview = URL.createObjectURL(blob)
      setState({ kind: 'analyzing', preview })
      void announce([p('analyse')])
      const data = await identifyPhone({ image: await fileToBase64(blob), mimeType: 'image/jpeg' })
      setState({ kind: 'result', preview, data })
      void announce(resultAnnouncement(data), { alarm: data.unknown ? 'error' : 'offer' })
    } catch (e) {
      console.error('[identify]', e)
      const tooMany = e instanceof FirebaseError && e.code === 'functions/resource-exhausted'
      setState({ kind: 'error', preview, tooMany })
      void announce([tooMany ? p('trop_essais') : p('erreur')], { alarm: 'error' })
    }
  }

  return (
    <>
      <Header back={autoCamera ? '/rechercher' : '/'} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <AnimatePresence mode="wait">
        {state.kind === 'tips' && <Tips key="tips" onPick={pick} />}
        {state.kind === 'analyzing' && <Analyzing key="analyzing" preview={state.preview} />}
        {state.kind === 'result' && (
          <Result key="result" preview={state.preview} data={state.data} onRetry={() => setState({ kind: 'tips' })} />
        )}
        {state.kind === 'error' && (
          <motion.main key="error" className="screen screen-center" variants={screen} initial="initial" animate="animate" exit="exit">
            <div className="identify-error shake">✕</div>
            <AudioHint segments={[state.tooMany ? p('trop_essais') : p('erreur')]} auto={false} />
            <RetryButtons onPick={pick} />
          </motion.main>
        )}
      </AnimatePresence>
    </>
  )
}

function resultAnnouncement(data: IdentifyResponse): Segment[] {
  const best = data.candidates[0]
  if (!best) return [p('inconnu')]
  const seq: Segment[] = [p('resultat'), { tech: best.name }]
  if (best.confidence < SURE_THRESHOLD) seq.push(p('pas_sur'))
  return seq
}

/** Conseils pour une bonne photo, en images (§9). */
function Tips({ onPick }: { onPick: (f: 'camera' | 'gallery') => void }) {
  return (
    <motion.main className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="step-head">
        <IconCamera size={36} className="gold-text" />
        <h1 className="title">Photo</h1>
        <AudioHint segments={[p('identifier'), p('conseil_photo')]} />
      </div>
      <motion.div className="tips" variants={cascade} initial="initial" animate="animate">
        <motion.div className="tip card is-best" variants={listItem}>
          <PhoneSilhouette camera="square3" size={110} />
          <span className="tip-badge ok">
            <IconCheck size={18} />
          </span>
          <span className="label">Dos</span>
        </motion.div>
        <motion.div className="tip card" variants={listItem}>
          <div className="tip-settings" aria-hidden="true">
            <span />
            <span />
            <span className="is-on" />
            <span />
          </div>
          <span className="tip-badge ok">
            <IconCheck size={18} />
          </span>
          <span className="label">Réglages → Infos</span>
        </motion.div>
      </motion.div>
      <motion.button
        type="button"
        className="camera-hero camera-hero-btn"
        whileTap={{ scale: 0.94 }}
        transition={spring}
        onClick={() => onPick('camera')}
      >
        <span className="halo" />
        <IconCamera size={64} />
        <span>Photo</span>
      </motion.button>
      <button type="button" className="btn btn-wide" onClick={() => onPick('gallery')}>
        <IconGallery size={28} className="gold-text" /> Galerie
      </button>
    </motion.main>
  )
}

/** Cadre de scan or qui balaie la photo pendant l'analyse. */
function Analyzing({ preview }: { preview: string }) {
  return (
    <motion.main className="screen screen-center" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="scan">
        <img src={preview} alt="" />
        <span className="scan-corners" aria-hidden="true" />
        <span className="scan-line" aria-hidden="true" />
      </div>
      <div className="dots" aria-label="Analyse en cours">
        <span />
        <span />
        <span />
      </div>
      <AudioHint segments={[p('analyse')]} auto={false} />
    </motion.main>
  )
}

function Result({ preview, data, onRetry }: { preview: string; data: IdentifyResponse; onRetry: () => void }) {
  const { profile } = useSession()
  const [selected, setSelected] = useState<string | null>(data.candidates[0]?.modelId ?? null)
  const [confirmed, setConfirmed] = useState<string | null | undefined>(undefined)
  const main = data.candidates.find((c) => c.modelId === selected)
  const others = data.candidates.filter((c) => c.modelId !== selected)
  const sure = (data.candidates[0]?.confidence ?? 0) >= SURE_THRESHOLD

  const confirm = (modelId: string | null) => {
    setConfirmed(modelId)
    void playSound('success')
    if (modelId) void announce([p('confirme'), { tech: data.candidates.find((c) => c.modelId === modelId)!.name }])
    confirmIdentification({ identificationId: data.identificationId, modelId }).catch((e) => console.warn('[identify] confirm', e))
  }

  if (data.unknown || !main) {
    return (
      <motion.main className="screen screen-center" variants={screen} initial="initial" animate="animate" exit="exit">
        <img className="result-thumb" src={preview} alt="" />
        <div className="unknown-mark" aria-hidden="true">
          ?
        </div>
        <AudioHint segments={[p('inconnu')]} auto={false} />
        <button type="button" className="btn btn-primary btn-wide" onClick={onRetry}>
          <IconCamera size={28} /> Reprendre
        </button>
      </motion.main>
    )
  }

  return (
    <motion.main className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
      <LayoutGroup>
        <motion.div layout className={`result-card card${confirmed !== undefined ? ' is-confirmed' : ''}`}>
          <motion.div
            layoutId={`cand-${main.modelId}`}
            className="result-main"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: easeOut }}
          >
            <PhoneSilhouette camera={main.camera} size={130} />
            <div className="result-text">
              <div className="result-name">{main.name}</div>
              {main.releaseYear && <div className="label">{main.releaseYear}</div>}
              <ConfidenceBar value={main.confidence} />
            </div>
            <AudioHint segments={[p('resultat'), { tech: main.name }]} auto={false} />
          </motion.div>

          {data.clues.length > 0 && (
            <ul className="clues">
              {data.clues.map((c) => (
                <li key={c}>
                  <IconBolt size={16} className="gold-text" /> {c}
                </li>
              ))}
            </ul>
          )}
        </motion.div>

        {confirmed === undefined && (
          <>
            {!sure && (
              <div className="not-sure" role="status">
                <span className="not-sure-icon" aria-hidden="true">
                  ?
                </span>
                <AudioHint segments={[p('pas_sur')]} auto={false} />
              </div>
            )}
            {others.length > 0 && (
              <motion.div className="alternatives" variants={cascade} initial="initial" animate="animate">
                {others.map((c) => (
                  <AlternativeTile key={c.modelId} c={c} onClick={() => setSelected(c.modelId)} />
                ))}
              </motion.div>
            )}
            <motion.button
              type="button"
              layout
              className="btn btn-primary btn-wide confirm-btn"
              whileTap={{ scale: 0.95 }}
              onClick={() => confirm(main.modelId)}
            >
              <IconCheck size={28} /> C’est lui
            </motion.button>
            <button type="button" className="btn btn-wide" onClick={() => confirm(null)}>
              ? Autre
            </button>
          </>
        )}

        {confirmed !== undefined && (
          <motion.div className="after-confirm" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
            <CheckBurst />
            {profile?.role === 'repairer' && confirmed && (
              <Link
                to={`/demande?modelId=${encodeURIComponent(confirmed)}${data.part ? `&partId=${data.part}` : ''}`}
                className="btn btn-primary btn-wide"
              >
                <IconBolt size={26} /> Demander
              </Link>
            )}
            <button type="button" className="btn btn-wide" onClick={onRetry}>
              <IconCamera size={26} className="gold-text" /> Autre photo
            </button>
          </motion.div>
        )}
      </LayoutGroup>

      {data.commonParts.length > 0 && (
        <section className="common-parts" aria-label="Pièces souvent changées">
          {data.commonParts.map((part) => (
            <div key={part} className={`part-chip${part === data.part ? ' is-damaged' : ''}`}>
              <PartIcon part={part} size={34} />
              <span>{PART_LABELS[part] ?? part}</span>
            </div>
          ))}
        </section>
      )}
      {data.mock && <p className="label mock-note">Démo (sans IA)</p>}
    </motion.main>
  )
}

function AlternativeTile({ c, onClick }: { c: Candidate; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      layoutId={`cand-${c.modelId}`}
      variants={listItem}
      className="alt-tile"
      whileTap={{ scale: 0.94 }}
      transition={spring}
      onClick={onClick}
    >
      <PhoneSilhouette camera={c.camera} size={64} />
      <span className="alt-name">{c.name}</span>
      <ConfidenceBar value={c.confidence} small />
    </motion.button>
  )
}

/** Barre de confiance : se remplit (scaleX) avec la couleur de l'état. */
function ConfidenceBar({ value, small = false }: { value: number; small?: boolean }) {
  const color = value >= SURE_THRESHOLD ? 'var(--ok)' : value >= 0.3 ? 'var(--wait)' : 'var(--no)'
  return (
    <div
      className={`confidence${small ? ' is-small' : ''}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <motion.span
        style={{ background: color }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: value }}
        transition={{ duration: 0.45, ease: easeOut, delay: 0.15 }}
      />
      {!small && <b>{Math.round(value * 100)} %</b>}
    </div>
  )
}

function CheckBurst() {
  return (
    <motion.div className="check-burst" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}>
      <IconCheck size={44} />
    </motion.div>
  )
}

function RetryButtons({ onPick }: { onPick: (f: 'camera' | 'gallery') => void }) {
  return (
    <div className="welcome-actions">
      <button type="button" className="btn btn-primary btn-wide" onClick={() => onPick('camera')}>
        <IconCamera size={28} /> Reprendre
      </button>
      <button type="button" className="btn btn-wide" onClick={() => onPick('gallery')}>
        <IconGallery size={28} className="gold-text" /> Galerie
      </button>
    </div>
  )
}
