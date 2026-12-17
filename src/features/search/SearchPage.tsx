// Rechercher un téléphone (onglet du menu, décision du porteur, déc. 2026) : comme la recherche Google
// par image. Le carré appareil photo ouvre l'identification par photo (l'IA propose, on confirme) ;
// la barre cherche dans le catalogue par marque, modèle ou surnom.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { useSession } from '../../app/session'
import { useAllModels, useBrands, type Model } from '../../lib/catalog'
import { isPartHidden, partLabel } from '../../lib/parts'
import { playSound } from '../../lib/sounds'
import { Header } from '../../components/Header'
import { ModelPhoto } from '../../components/ModelPhoto'
import { PartIcon } from '../../components/PartIcon'
import { IconCamera, IconClose, IconGallery, IconPhone, IconSearch } from '../../components/icons'
import { listItem, spring } from '../../motion/variants'
import './search.css'

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Pièces les plus remplacées (ordre du marché) : montrées sur la fiche d'un modèle. */
const COMMON_PARTS = ['screen', 'battery', 'charging_port', 'back_glass', 'back_camera', 'speaker']

export function SearchPage() {
  const { profile } = useSession()
  const { brands } = useBrands()
  const { models, loading } = useAllModels()
  const [q, setQ] = useState('')
  const [brandId, setBrandId] = useState<string | null>(null)
  const [open, setOpen] = useState<Model | null>(null)
  const brandName = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands])

  const results = useMemo(() => {
    const words = norm(q).split(' ').filter(Boolean)
    return models.filter((m) => {
      if (brandId && m.brandId !== brandId) return false
      if (!words.length) return true
      const hay = norm(`${brandName.get(m.brandId) ?? m.brandId} ${m.name} ${(m.aliases ?? []).join(' ')} ${m.releaseYear ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [models, q, brandId, brandName])
  const shown = q || brandId ? results.slice(0, 60) : results.slice(0, 12)

  return (
    <>
      <Header />
      <main className="screen search">
        <h1 className="title">Rechercher</h1>

        {/* Comme Google Lens : la photo d'abord. */}
        <Link to="/identifier?camera=1" className="lens-card" onClick={() => void playSound('tap')}>
          <span className="lens-icon">
            <IconCamera size={34} />
          </span>
          <span className="lens-text">
            <b>Prendre en photo</b>
            <small>Marque et modèle en quelques secondes</small>
          </span>
          <span className="lens-gallery" aria-hidden="true">
            <IconGallery size={22} />
          </span>
        </Link>

        <label className="search-bar">
          <IconSearch size={22} />
          <input
            type="search"
            inputMode="search"
            placeholder="iPhone XR, Galaxy A12, Spark…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Chercher une marque ou un modèle"
          />
          {q && (
            <button type="button" className="search-clear" aria-label="Effacer" onClick={() => setQ('')}>
              <IconClose size={18} />
            </button>
          )}
          <Link to="/identifier?camera=1" className="search-cam" aria-label="Chercher par photo">
            <IconCamera size={22} />
          </Link>
        </label>

        <div className="search-brands" role="group" aria-label="Marques">
          {brands.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`brand-chip${brandId === b.id ? ' is-on' : ''}`}
              style={{ ['--brand' as string]: b.color }}
              aria-pressed={brandId === b.id}
              onClick={() => setBrandId(brandId === b.id ? null : b.id)}
            >
              <span className="brand-chip-dot" aria-hidden="true" />
              {b.name}
            </button>
          ))}
        </div>

        <h2 className="search-sub">{q || brandId ? `${results.length} modèle${results.length > 1 ? 's' : ''}` : 'Les plus demandés'}</h2>
        {loading ? (
          <div className="dots">
            <span />
            <span />
            <span />
          </div>
        ) : shown.length === 0 ? (
          <div className="card empty-state">
            <IconSearch size={36} className="gold-text" />
            <span className="label">Rien trouvé : essayez la photo</span>
          </div>
        ) : (
          <ul className="model-grid">
            {shown.map((m) => (
              <motion.li key={m.id} variants={listItem} initial="initial" animate="animate" layout="position">
                <motion.button
                  type="button"
                  className="model-card"
                  whileTap={{ scale: 0.95 }}
                  transition={spring}
                  onClick={() => setOpen(m)}
                >
                  <ModelPhoto photo={m.photo} camera={m.camera} size={86} />
                  <b>{m.name}</b>
                  <small>
                    {brandName.get(m.brandId) ?? m.brandId}
                    {m.releaseYear ? ` · ${m.releaseYear}` : ''}
                  </small>
                </motion.button>
              </motion.li>
            ))}
          </ul>
        )}
      </main>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="sheet-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(null)}
            />
            <motion.section
              className="model-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={open.name}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              <button type="button" className="btn btn-icon sheet-close" aria-label="Fermer" onClick={() => setOpen(null)}>
                <IconClose size={22} />
              </button>
              <div className="sheet-head">
                <ModelPhoto photo={open.photo} camera={open.camera} size={150} eager />
                <div>
                  <span className="label">{brandName.get(open.brandId) ?? open.brandId}</span>
                  <h2 className="title">{open.name}</h2>
                  {open.releaseYear && <span className="sheet-year">Sorti en {open.releaseYear}</span>}
                  {!!open.aliases?.length && <small className="label">Aussi : {open.aliases.join(', ')}</small>}
                </div>
              </div>
              <h3 className="search-sub">Pièces souvent changées</h3>
              <ul className="sheet-parts">
                {(open.commonParts?.length ? open.commonParts : COMMON_PARTS)
                  .filter((id) => !isPartHidden(id))
                  .map((id) => {
                    const inner = (
                      <>
                        <PartIcon part={id} size={30} />
                        <span>{partLabel(id)}</span>
                      </>
                    )
                    return (
                      <li key={id}>
                        {profile?.role === 'repairer' ? (
                          <Link to={`/demande?modelId=${encodeURIComponent(open.id)}&partId=${id}`}>{inner}</Link>
                        ) : (
                          <span>{inner}</span>
                        )}
                      </li>
                    )
                  })}
              </ul>
              {profile?.role === 'repairer' && (
                <Link to={`/demande?modelId=${encodeURIComponent(open.id)}`} className="btn btn-primary btn-wide">
                  <IconPhone size={24} /> Commander une pièce
                </Link>
              )}
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
