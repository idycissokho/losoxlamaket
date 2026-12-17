// Identifier un téléphone par photo (fonction phare, accessible sans compte) — CLAUDE.md §5.1, §9.
// Comme la recherche Google par image : une photo du dos ou de l'avant suffit (jamais besoin d'aller dans les
// réglages du téléphone) ; dès la photo prise, tout est affiché d'un coup (marque, modèle,
// photo, année, sûr ou pas, autres possibilités, pièce abîmée, pièces souvent changées). L'IA propose :
// toucher une autre possibilité la met en avant. 2 photos par jour et par utilisateur (décision du porteur, déc. 2026).
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { FirebaseError } from 'firebase/app'
import { useSession } from '../../app/session'
import { announce, type Segment } from '../../lib/audio'
import { compressImage } from '../../lib/image'
import { p } from '../../lib/phrases'
import { playSound } from '../../lib/sounds'
import { useBrands, useModel } from '../../lib/catalog'
import { partLabel } from '../../lib/parts'
import { Header } from '../../components/Header'
import { ModelPhoto } from '../../components/ModelPhoto'
import { PartIcon } from '../../components/PartIcon'
import { PhoneSilhouette } from '../../components/PhoneSilhouette'
import { IconBolt, IconCamera, IconCheck, IconGallery, IconHourglass, IconSearch } from '../../components/icons'
import { cascade, easeOut, listItem, screen, spring } from '../../motion/variants'
import { confirmIdentification, fileToBase64, identifyPhone, identifyQuota, type Candidate, type IdentifyResponse } from './api'
import './identify.css'

/** Au-dessus : « Sûr » ; entre les deux : « Probable » ; en dessous : « Pas sûr ». */
const SURE = 0.6
const MAYBE = 0.3

type State =
  | { kind: 'tips' }
  | { kind: 'analyzing'; preview: string }
  | { kind: 'result'; preview: string; data: IdentifyResponse }
  | { kind: 'error'; preview: string | null; reason: 'limit' | 'offline' | 'failed' }

export function IdentifyScreen() {
  const [state, setState] = useState<State>({ kind: 'tips' })
  const [remaining, setRemaining] = useState<number | null | undefined>(undefined)
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  const pick = (from: 'camera' | 'gallery') => (from === 'camera' ? camRef : galRef).current?.click()
  // Venue de « Photo » / « Rechercher » (?camera=1) : l'appareil photo s'ouvre tout de suite, comme Google Lens.
  const [params] = useSearchParams()
  const autoCamera = params.get('camera') === '1'
  useEffect(() => {
    if (autoCamera) camRef.current?.click()
  }, [autoCamera])
  useEffect(() => {
    identifyQuota()
      .then((q) => setRemaining(q.remaining))
      .catch(() => setRemaining(undefined))
  }, [])

  async function onFile(file?: File) {
    if (!file) return
    let preview: string | null = null
    try {
      const blob = await compressImage(file)
      preview = URL.createObjectURL(blob)
      setState({ kind: 'analyzing', preview })
      void announce([p('analyse')])
      const data = await identifyPhone({ image: await fileToBase64(blob), mimeType: 'image/jpeg' })
      setRemaining(data.remaining)
      setState({ kind: 'result', preview, data })
      void announce(resultAnnouncement(data), { alarm: data.unknown ? 'error' : 'offer' })
    } catch (e) {
      console.info('[identify]', e)
      const code = e instanceof FirebaseError ? e.code : ''
      const reason = code === 'functions/resource-exhausted' ? 'limit' : navigator.onLine ? 'failed' : 'offline'
      if (reason === 'limit') setRemaining(0)
      setState({ kind: 'error', preview, reason })
      void announce([reason === 'limit' ? p('trop_essais') : p('erreur')], { alarm: 'error' })
    }
  }

  const retry = () => setState({ kind: 'tips' })

  return (
    <>
      <Header back={autoCamera ? '/rechercher' : '/'} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <AnimatePresence mode="wait">
        {state.kind === 'tips' &&
          (remaining === 0 ? <LimitReached key="limit" /> : <Tips key="tips" onPick={pick} remaining={remaining} />)}
        {state.kind === 'analyzing' && <Analyzing key="analyzing" preview={state.preview} />}
        {state.kind === 'result' && <Result key="result" preview={state.preview} data={state.data} onRetry={retry} />}
        {state.kind === 'error' &&
          (state.reason === 'limit' ? (
            <LimitReached key="limit" />
          ) : (
            <motion.main
              key="error"
              className="screen screen-center id-message"
              variants={screen}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {state.preview && <img className="result-thumb" src={state.preview} alt="" />}
              <div className="identify-error shake" aria-hidden="true">
                !
              </div>
              <h1 className="title">{state.reason === 'offline' ? 'Pas de connexion' : 'Analyse impossible'}</h1>
              <p className="id-lead">Votre photo n’est pas comptée. Réessayez.</p>
              <RetryButtons onPick={pick} />
            </motion.main>
          ))}
      </AnimatePresence>
    </>
  )
}

function resultAnnouncement(data: IdentifyResponse): Segment[] {
  const best = data.candidates[0]
  if (!best) return [p('inconnu')]
  const seq: Segment[] = [p('resultat'), { tech: best.name }]
  if (best.confidence < SURE) seq.push(p('pas_sur'))
  return seq
}

/** Photos qui restent aujourd'hui. */
function Remaining({ n }: { n: number | null | undefined }) {
  if (n === undefined || n === null) return null
  return (
    <p className={`id-left${n === 0 ? ' is-zero' : ''}`}>
      <IconCamera size={18} /> {n === 0 ? 'Plus de photo aujourd’hui' : `Encore ${n} photo${n > 1 ? 's' : ''} aujourd’hui`}
    </p>
  )
}

/** Conseils pour une bonne photo, en images (§9). */
function Tips({ onPick, remaining }: { onPick: (f: 'camera' | 'gallery') => void; remaining: number | null | undefined }) {
  return (
    <motion.main className="screen" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="step-head">
        <IconCamera size={36} className="gold-text" />
        <h1 className="title">Quel téléphone ?</h1>
      </div>
      <motion.div className="tips" variants={cascade} initial="initial" animate="animate">
        <motion.div className="tip card is-best" variants={listItem}>
          <PhoneSilhouette camera="square3" size={110} />
          <span className="tip-badge ok">
            <IconCheck size={18} />
          </span>
          <span className="label">Dos</span>
        </motion.div>
        <motion.div className="tip card is-best" variants={listItem}>
          <svg className="tip-front" width="56" height="110" viewBox="0 0 56 110" aria-hidden="true">
            <rect x="2" y="2" width="52" height="106" rx="10" />
            <rect className="tip-screen" x="7" y="7" width="42" height="96" rx="6" />
            <circle cx="28" cy="14" r="3" />
          </svg>
          <span className="tip-badge ok">
            <IconCheck size={18} />
          </span>
          <span className="label">Devant</span>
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
      <Remaining n={remaining} />
    </motion.main>
  )
}

/** 2 photos par jour : rien à envoyer, on le dit tout de suite (et on propose la recherche par nom). */
function LimitReached() {
  return (
    <motion.main className="screen screen-center id-message" variants={screen} initial="initial" animate="animate" exit="exit">
      <div className="id-limit-mark" aria-hidden="true">
        <IconHourglass size={44} />
      </div>
      <h1 className="title">Revenez demain</h1>
      <p className="id-lead">2 photos par jour. Vous pouvez chercher le modèle par son nom.</p>
      <Link to="/rechercher" className="btn btn-primary btn-wide">
        <IconSearch size={26} /> Chercher par nom
      </Link>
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
      <p className="id-lead">Analyse…</p>
      <div className="dots" aria-label="Analyse en cours">
        <span />
        <span />
        <span />
      </div>
    </motion.main>
  )
}

function SurePill({ value }: { value: number }) {
  const tone = value >= SURE ? 'ok' : value >= MAYBE ? 'wait' : 'no'
  const label = value >= SURE ? 'Sûr' : value >= MAYBE ? 'Probable' : 'Pas sûr'
  return (
    <span className={`id-sure tone-${tone}`}>
      {value >= SURE ? <IconCheck size={16} /> : <b aria-hidden="true">?</b>} {label} · {Math.round(value * 100)} %
    </span>
  )
}

function Result({ preview, data, onRetry }: { preview: string; data: IdentifyResponse; onRetry: () => void }) {
  const { profile } = useSession()
  const { brands } = useBrands()
  const [selected, setSelected] = useState<string | null>(data.candidates[0]?.modelId ?? null)
  const main = data.candidates.find((c) => c.modelId === selected) ?? null
  const model = useModel(main?.modelId)
  const others = data.candidates.filter((c) => c.modelId !== main?.modelId)
  const brand = main ? brands.find((b) => b.id === main.brandId) : null
  const isRepairer = profile?.role === 'repairer'
  const parts = [...new Set([...(data.part ? [data.part] : []), ...data.commonParts])]

  // Le réparateur commande : son choix sert à mesurer la précision de l'IA (§9).
  const confirm = () => {
    if (!main) return
    void playSound('success')
    confirmIdentification({ identificationId: data.identificationId, modelId: main.modelId }).catch((e) =>
      console.info('[identify] confirm', e),
    )
  }

  if (data.unknown || (!main && !data.guess)) {
    return (
      <motion.main className="screen screen-center id-message" variants={screen} initial="initial" animate="animate" exit="exit">
        <img className="result-thumb" src={preview} alt="" />
        <div className="unknown-mark" aria-hidden="true">
          ?
        </div>
        <h1 className="title">Pas reconnu</h1>
        <p className="id-lead">Prenez le dos du téléphone, bien éclairé, en entier.</p>
        <button type="button" className="btn btn-primary btn-wide" onClick={onRetry}>
          <IconCamera size={28} /> Reprendre
        </button>
        <Remaining n={data.remaining} />
      </motion.main>
    )
  }

  const name = main?.name ?? data.guess!.name
  const year = main?.releaseYear ?? data.guess?.year
  const brandName = main ? (brand?.name ?? '') : (data.guess?.brand ?? '')
  // La fiche décrit ce que l'IA a reconnu : on la cache si l'utilisateur met en avant une autre possibilité.
  const showFacts = data.facts.length > 0 && (!main || main.modelId === data.candidates[0]?.modelId)

  return (
    <motion.main className="screen id-result" variants={screen} initial="initial" animate="animate" exit="exit">
      <motion.section
        key={main?.modelId ?? 'guess'}
        className="card id-hero"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: easeOut }}
      >
        <div className="id-pics">
          <img className="id-shot" src={preview} alt="Votre photo" />
          <span className="id-arrow" aria-hidden="true">
            ➜
          </span>
          {main ? <ModelPhoto photo={model?.photo} camera={main.camera} size={150} eager /> : <PhoneSilhouette camera={null} size={135} />}
        </div>
        {brandName && (
          <span className="id-brand" style={{ ['--brand' as string]: brand?.color ?? 'var(--gold-deep)' }}>
            {brandName}
          </span>
        )}
        <h1 className="id-name">{name}</h1>
        <div className="id-facts">
          {year && <span className="id-year">Sorti en {year}</span>}
          {main ? <SurePill value={main.confidence} /> : <SurePill value={data.guess!.confidence} />}
        </div>
        {!main && <span className="id-out">Pas encore dans le catalogue</span>}
      </motion.section>

      {data.part && (
        <div className="id-damage" role="status">
          <PartIcon part={data.part} size={30} />
          <span>
            <b>{partLabel(data.part)}</b> abîmé(e)
          </span>
        </div>
      )}

      <div className="id-actions">
        {isRepairer && main && (
          <Link
            to={`/demande?modelId=${encodeURIComponent(main.modelId)}${data.part ? `&partId=${data.part}` : ''}`}
            className="btn btn-primary btn-wide"
            onClick={confirm}
          >
            <IconBolt size={26} /> Commander une pièce
          </Link>
        )}
        <button type="button" className="btn btn-wide" onClick={onRetry}>
          <IconCamera size={26} className="gold-text" /> Autre photo
        </button>
        <Remaining n={data.remaining} />
      </div>

      {showFacts && (
        <section className="card id-facts-card">
          <h2 className="id-sub">Fiche · selon l’IA</h2>
          <dl className="id-fiche">
            {data.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {others.length > 0 && (
        <section>
          <h2 className="id-sub">Ou peut-être</h2>
          <motion.div className="alternatives" variants={cascade} initial="initial" animate="animate">
            {others.map((c) => (
              <AlternativeTile key={c.modelId} c={c} onClick={() => setSelected(c.modelId)} />
            ))}
          </motion.div>
        </section>
      )}

      {main && parts.length > 0 && (
        <section>
          <h2 className="id-sub">Pièces souvent changées</h2>
          <div className="common-parts">
            {parts.map((part) => {
              const inner = (
                <>
                  <PartIcon part={part} size={34} />
                  <span>{partLabel(part)}</span>
                </>
              )
              const cls = `part-chip${part === data.part ? ' is-damaged' : ''}`
              return isRepairer ? (
                <Link
                  key={part}
                  className={cls}
                  to={`/demande?modelId=${encodeURIComponent(main.modelId)}&partId=${part}`}
                  onClick={confirm}
                >
                  {inner}
                </Link>
              ) : (
                <div key={part} className={cls}>
                  {inner}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {data.clues.length > 0 && (
        <section>
          <h2 className="id-sub">Ce que l’IA a vu</h2>
          <ul className="clues">
            {data.clues.map((c) => (
              <li key={c}>
                <IconBolt size={16} className="gold-text" /> {c}
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.mock && <p className="label mock-note">Démo (sans IA)</p>}
    </motion.main>
  )
}

function AlternativeTile({ c, onClick }: { c: Candidate; onClick: () => void }) {
  const model = useModel(c.modelId)
  return (
    <motion.button type="button" variants={listItem} className="alt-tile" whileTap={{ scale: 0.94 }} transition={spring} onClick={onClick}>
      <ModelPhoto photo={model?.photo} camera={c.camera} size={64} />
      <span className="alt-name">{c.name}</span>
      <span className="label">{Math.round(c.confidence * 100)} %</span>
    </motion.button>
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
