// Catalogue (CLAUDE.md §8) : marques, modèles et pièces que voient les réparateurs, modifiables sans toucher
// au code ni à la console Firebase. Chaque changement est en ligne tout de suite sur tous les téléphones.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AnimatePresence } from 'motion/react'
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useBrands, useParts, type Model, type Part } from '../../lib/catalog'
import { uploadMedia } from '../../lib/api'
import { compressImage } from '../../lib/image'
import { playSound } from '../../lib/sounds'
import type { Brand } from '../../components/BrandBadge'
import { ModelPhoto } from '../../components/ModelPhoto'
import { PartPhoto } from '../../components/PartPhoto'
import { PhoneSilhouette, type CameraLayout } from '../../components/PhoneSilhouette'
import { Loading, PageHead } from './Dashboard'
import { Drawer } from './Transactions'

const LAYOUTS: { id: CameraLayout; label: string }[] = [
  { id: 'single', label: '1 caméra' },
  { id: 'dual-v', label: '2 l’une sur l’autre' },
  { id: 'square2', label: '2 dans un carré' },
  { id: 'square3', label: '3 dans un carré' },
  { id: 'column3', label: '3 en colonne' },
]

const DEFAULT_PARTS = ['screen', 'battery', 'charging_port']

/** « Galaxy A12 » → « galaxy-a12 » (identifiant stable, sans accents). */
const slug = (s: string, sep = '-') =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, sep)
    .replace(new RegExp(`^${sep}|${sep}$`, 'g'), '')

type CatalogModel = Model

function useAllModelsLive(): { models: CatalogModel[]; ready: boolean } {
  const [state, setState] = useState<{ models: CatalogModel[]; ready: boolean }>({ models: [], ready: false })
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'models'),
        (snap) => setState({ models: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogModel, 'id'>) })), ready: true }),
        (err) => {
          console.error('[dashboard] catalogue', err)
          setState((s) => ({ ...s, ready: true }))
        },
      ),
    [],
  )
  return state
}

/** Photo choisie par l'admin → WebP léger (garde la transparence), sinon JPEG. */
async function preparePhoto(file: File): Promise<Blob> {
  try {
    return await compressImage(file, { maxSide: 640, maxBytes: 90 * 1024, type: 'image/webp' })
  } catch {
    return compressImage(file, { maxSide: 640, maxBytes: 90 * 1024 })
  }
}

async function sendPhoto(kind: 'models' | 'parts', id: string, blob: Blob): Promise<string> {
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  return uploadMedia(`catalog/${kind}/${id}.${ext}`, blob, blob.type)
}

/** Réécrit l'ordre 0, 1, 2… après un déplacement (corrige au passage les trous et doublons). */
async function saveOrder(coll: 'brands' | 'parts', ids: string[]) {
  const batch = writeBatch(db)
  ids.forEach((id, order) => batch.update(doc(db, coll, id), { order }))
  await batch.commit()
}

function move<T>(list: T[], i: number, delta: number): T[] {
  const j = i + delta
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

type Tab = 'modeles' | 'marques' | 'pieces'
type Note = { ok: boolean; text: string } | null

export function Catalog() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') ?? 'modeles') as Tab
  const { brands, loading: brandsLoading } = useBrands()
  const { models, ready } = useAllModelsLive()
  const parts = useParts({ all: true })
  const [note, setNote] = useState<Note>(null)
  const [editing, setEditing] = useState<{ kind: 'model' | 'brand' | 'part'; id: string | null } | null>(null)

  const setTab = (t: Tab) => {
    setNote(null)
    setParams(t === 'modeles' ? {} : { tab: t }, { replace: true })
  }
  const done = (text: string) => {
    setEditing(null)
    setNote({ ok: true, text })
    void playSound('success')
  }
  const failed = (e: unknown) => {
    console.error('[dashboard] catalogue', e)
    setNote({ ok: false, text: 'Enregistrement refusé. Vérifiez la connexion et réessayez.' })
    void playSound('error')
  }

  const addLabel = { modeles: 'Ajouter un modèle', marques: 'Ajouter une marque', pieces: 'Ajouter une pièce' }[tab]
  const addKind = ({ modeles: 'model', marques: 'brand', pieces: 'part' } as const)[tab]

  return (
    <>
      <PageHead title="Catalogue" sub="Ce que voient les réparateurs. Changé tout de suite sur tous les téléphones.">
        <button type="button" className="db-btn is-gold" onClick={() => setEditing({ kind: addKind, id: null })}>
          + {addLabel}
        </button>
      </PageHead>
      <div className="db-filters">
        <div className="db-seg" role="tablist">
          {(
            [
              ['modeles', `Modèles · ${models.length}`],
              ['marques', `Marques · ${brands.length}`],
              ['pieces', `Pièces · ${parts.filter((p) => !p.hidden).length}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'is-on' : ''}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {note && <p className={note.ok ? 'db-ok' : 'db-error'}>{note.text}</p>}

      {!ready || brandsLoading ? (
        <Loading />
      ) : tab === 'marques' ? (
        <BrandsTable brands={brands} models={models} onEdit={(id) => setEditing({ kind: 'brand', id })} onError={failed} />
      ) : tab === 'pieces' ? (
        <PartsTable parts={parts} onEdit={(id) => setEditing({ kind: 'part', id })} onError={failed} />
      ) : (
        <ModelsTable brands={brands} models={models} onEdit={(id) => setEditing({ kind: 'model', id })} />
      )}

      <AnimatePresence>
        {editing?.kind === 'model' && (
          <ModelForm
            key="model"
            model={models.find((m) => m.id === editing.id) ?? null}
            models={models}
            brands={brands}
            parts={parts.filter((p) => !p.hidden)}
            defaultBrand={params.get('marque')}
            onClose={() => setEditing(null)}
            onDone={done}
            onError={failed}
          />
        )}
        {editing?.kind === 'brand' && (
          <BrandForm
            key="brand"
            brand={brands.find((b) => b.id === editing.id) ?? null}
            brands={brands}
            modelCount={models.filter((m) => m.brandId === editing.id).length}
            onClose={() => setEditing(null)}
            onDone={done}
            onError={failed}
          />
        )}
        {editing?.kind === 'part' && (
          <PartForm
            key="part"
            part={parts.find((p) => p.id === editing.id) ?? null}
            parts={parts}
            onClose={() => setEditing(null)}
            onDone={done}
            onError={failed}
          />
        )}
      </AnimatePresence>
    </>
  )
}

/* ───────────── Modèles ───────────── */

function ModelsTable({ brands, models, onEdit }: { brands: Brand[]; models: CatalogModel[]; onEdit: (id: string) => void }) {
  const [params, setParams] = useSearchParams()
  const brandId = params.get('marque') ?? 'all'
  const [q, setQ] = useState('')
  const brandName = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands])
  const brandOrder = useMemo(() => new Map(brands.map((b, i) => [b.id, i])), [brands])
  const rows = useMemo(() => {
    const needle = slug(q, ' ')
    return models
      .filter((m) => brandId === 'all' || m.brandId === brandId)
      .filter((m) => !needle || slug([m.name, ...(m.aliases ?? []), m.releaseYear ?? ''].join(' '), ' ').includes(needle))
      .sort(
        (a, b) =>
          (brandOrder.get(a.brandId) ?? 99) - (brandOrder.get(b.brandId) ?? 99) ||
          (b.requestCount ?? 0) - (a.requestCount ?? 0) ||
          a.name.localeCompare(b.name, 'fr', { numeric: true }),
      )
  }, [models, brandId, q, brandOrder])
  const pick = (id: string) => {
    const next = new URLSearchParams(params)
    if (id === 'all') next.delete('marque')
    else next.set('marque', id)
    setParams(next, { replace: true })
  }
  return (
    <>
      <div className="db-filters">
        <div className="db-seg">
          <button type="button" className={brandId === 'all' ? 'is-on' : ''} onClick={() => pick('all')}>
            Toutes
          </button>
          {brands.map((b) => (
            <button key={b.id} type="button" className={brandId === b.id ? 'is-on' : ''} onClick={() => pick(b.id)}>
              {b.name}
            </button>
          ))}
        </div>
        <input
          className="db-search"
          placeholder="Chercher un modèle, un surnom, une année"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <section className="db-card db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              <th>Modèle</th>
              <th>Marque</th>
              <th className="num">Année</th>
              <th>Surnoms</th>
              <th className="num">Demandes</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} onClick={() => onEdit(m.id)} className="db-click">
                <td>
                  <span className="db-part">
                    <ModelPhoto photo={m.photo} camera={m.camera} size={44} />
                    <b>{m.name}</b>
                  </span>
                </td>
                <td>{brandName.get(m.brandId) ?? m.brandId}</td>
                <td className="num">{m.releaseYear ?? '—'}</td>
                <td className="db-muted">{(m.aliases ?? []).join(', ') || '—'}</td>
                <td className="num">{m.requestCount ?? 0}</td>
                <td className="num">
                  <span className="db-more">Modifier</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="db-empty">Aucun modèle{q ? ' pour cette recherche' : ''}.</p>}
      </section>
    </>
  )
}

interface FormProps {
  onClose: () => void
  onDone: (text: string) => void
  onError: (e: unknown) => void
}

function ModelForm({
  model,
  models,
  brands,
  parts,
  defaultBrand,
  onClose,
  onDone,
  onError,
}: FormProps & { model: CatalogModel | null; models: CatalogModel[]; brands: Brand[]; parts: Part[]; defaultBrand: string | null }) {
  const isNew = !model
  const [brandId, setBrandId] = useState(
    model?.brandId ?? (defaultBrand && brands.some((b) => b.id === defaultBrand) ? defaultBrand : brands[0]?.id) ?? '',
  )
  const [name, setName] = useState(model?.name ?? '')
  const [year, setYear] = useState(() => (model?.releaseYear ? String(model.releaseYear) : String(new Date().getFullYear())))
  const [aliases, setAliases] = useState((model?.aliases ?? []).join(', '))
  const [camera, setCamera] = useState<CameraLayout>((model?.camera as CameraLayout) ?? 'square3')
  const [common, setCommon] = useState<string[]>(model?.commonParts ?? DEFAULT_PARTS)
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | 'remove' | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => () => (photo && photo !== 'remove' ? URL.revokeObjectURL(photo.url) : undefined), [photo])

  const id = model?.id ?? `${brandId}-${slug(name)}`
  const taken = isNew && !!slug(name) && models.some((m) => m.id === id)
  const shownPhoto = photo === 'remove' ? null : (photo?.url ?? model?.photo ?? null)

  const save = async () => {
    const n = name.trim()
    if (!n || !brandId || taken) return
    setBusy(true)
    try {
      const fields = {
        name: n,
        releaseYear: Number(year) >= 2000 ? Number(year) : null,
        aliases: [
          ...new Set(
            aliases
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
          ),
        ],
        camera,
        commonParts: common,
        updatedAt: serverTimestamp(),
      }
      if (isNew) {
        await setDoc(doc(db, 'models', id), {
          ...fields,
          brandId,
          silhouette: null,
          photo: null,
          requestCount: 0,
          createdAt: serverTimestamp(),
        })
      } else {
        await updateDoc(doc(db, 'models', id), fields)
      }
      if (photo === 'remove') await updateDoc(doc(db, 'models', id), { photo: null })
      else if (photo) await updateDoc(doc(db, 'models', id), { photo: await sendPhoto('models', id, photo.blob) })
      onDone(isNew ? `${n} ajouté` : `${n} enregistré`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }
  const remove = async () => {
    if (!model) return
    if (!window.confirm(`Supprimer ${model.name} du catalogue ? Les anciennes demandes gardent son nom.`)) return
    setBusy(true)
    try {
      await deleteDoc(doc(db, 'models', model.id))
      onDone(`${model.name} supprimé`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }

  return (
    <Drawer title={isNew ? 'Nouveau modèle' : model.name} onClose={onClose}>
      <form
        className="db-form db-cat-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) setProblem('Donnez un nom au modèle.')
          else void save()
        }}
      >
        <label>
          <span>Marque</span>
          <select value={brandId} onChange={(e) => setBrandId(e.target.value)} disabled={!isNew}>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Nom</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setProblem('')
            }}
            maxLength={40}
            placeholder="ex. Galaxy A12"
            autoFocus={isNew}
          />
          {taken && <small className="db-warn">Ce modèle existe déjà.</small>}
          {problem && <small className="db-warn">{problem}</small>}
        </label>
        <div className="db-cat-pair">
          <label>
            <span>Année de sortie</span>
            <input inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          </label>
          <label>
            <span>Surnoms</span>
            <input value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="ex. A12, A125" />
            <small>Séparés par des virgules. Servent à la recherche.</small>
          </label>
        </div>

        <h3>Photo du dos</h3>
        <div className="db-cat-photo">
          <ModelPhoto photo={shownPhoto} camera={camera} size={120} eager />
          <div>
            <PhotoButton
              onPick={(blob) => setPhoto({ blob, url: URL.createObjectURL(blob) })}
              onError={() => setProblem('Photo illisible.')}
            />
            {shownPhoto && (
              <button type="button" className="db-btn" onClick={() => setPhoto('remove')}>
                Retirer la photo
              </button>
            )}
            <small>Dos du téléphone, fond blanc ou détouré, sans logo. Sans photo : le dessin ci-contre.</small>
          </div>
        </div>

        <h3>Caméras (dessin sans photo)</h3>
        <div className="db-layouts" role="radiogroup" aria-label="Caméras">
          {LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={camera === l.id}
              aria-label={l.label}
              title={l.label}
              className={`db-layout${camera === l.id ? ' is-on' : ''}`}
              onClick={() => setCamera(l.id)}
            >
              <PhoneSilhouette camera={l.id} size={52} />
            </button>
          ))}
        </div>

        <h3>Pièces souvent changées</h3>
        <div className="db-chips">
          {parts.map((p) => {
            const on = common.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                className={`db-chip${on ? ' is-on' : ''}`}
                onClick={() => setCommon(on ? common.filter((x) => x !== p.id) : [...common, p.id])}
              >
                {on ? '✓ ' : ''}
                {p.name}
              </button>
            )
          })}
        </div>

        <FormActions busy={busy} disabled={taken || !brandId} onDelete={isNew ? undefined : remove} deleteLabel="Supprimer le modèle" />
      </form>
    </Drawer>
  )
}

/* ───────────── Marques ───────────── */

function BrandsTable({
  brands,
  models,
  onEdit,
  onError,
}: {
  brands: Brand[]
  models: CatalogModel[]
  onEdit: (id: string) => void
  onError: (e: unknown) => void
}) {
  const count = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of models) m.set(x.brandId, (m.get(x.brandId) ?? 0) + 1)
    return m
  }, [models])
  return (
    <>
      <p className="db-muted db-cat-hint">L’ordre est celui des ronds autour du cercle « Commander ».</p>
      <section className="db-card db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              <th>Ordre</th>
              <th>Marque</th>
              <th className="num">Modèles</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {brands.map((b, i) => (
              <tr key={b.id}>
                <td>
                  <OrderButtons
                    name={b.name}
                    first={i === 0}
                    last={i === brands.length - 1}
                    onMove={(d) =>
                      void saveOrder(
                        'brands',
                        move(brands, i, d).map((x) => x.id),
                      ).catch(onError)
                    }
                  />
                </td>
                <td>
                  <span className="db-part">
                    <span className="db-swatch" style={{ background: b.color }} aria-hidden="true" />
                    <b>{b.name}</b>
                  </span>
                </td>
                <td className="num">{count.get(b.id) ?? 0}</td>
                <td className="num">
                  <button type="button" className="db-btn is-small" onClick={() => onEdit(b.id)}>
                    Modifier
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

function BrandForm({
  brand,
  brands,
  modelCount,
  onClose,
  onDone,
  onError,
}: FormProps & { brand: Brand | null; brands: Brand[]; modelCount: number }) {
  const isNew = !brand
  const [name, setName] = useState(brand?.name ?? '')
  const [color, setColor] = useState(brand?.color ?? '#1F4FA8')
  const [busy, setBusy] = useState(false)
  const id = brand?.id ?? slug(name)
  const taken = isNew && !!id && brands.some((b) => b.id === id)

  const save = async () => {
    const n = name.trim()
    if (!n || !id || taken) return
    setBusy(true)
    try {
      if (isNew) await setDoc(doc(db, 'brands', id), { name: n, color, order: brands.length })
      else await updateDoc(doc(db, 'brands', id), { name: n, color })
      onDone(isNew ? `${n} ajoutée` : `${n} enregistrée`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }
  const remove = async () => {
    if (!brand || modelCount > 0) return
    if (!window.confirm(`Supprimer la marque ${brand.name} ?`)) return
    setBusy(true)
    try {
      await deleteDoc(doc(db, 'brands', brand.id))
      await saveOrder(
        'brands',
        brands.filter((b) => b.id !== brand.id).map((b) => b.id),
      )
      onDone(`${brand.name} supprimée`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }
  return (
    <Drawer title={isNew ? 'Nouvelle marque' : brand.name} onClose={onClose}>
      <form
        className="db-form db-cat-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label>
          <span>Nom</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="ex. Nokia" autoFocus={isNew} />
          {taken && <small className="db-warn">Cette marque existe déjà.</small>}
        </label>
        <label>
          <span>Couleur du rond</span>
          <span className="db-cat-color">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur" />
            <span className="db-cat-badge" style={{ background: color }}>
              {name.trim() || 'Marque'}
            </span>
          </span>
          <small>Choisissez une couleur foncée : le nom est écrit en blanc dessus. Pas de logo officiel.</small>
        </label>
        <FormActions
          busy={busy}
          disabled={taken || !id}
          onDelete={isNew ? undefined : remove}
          deleteLabel="Supprimer la marque"
          deleteBlocked={modelCount > 0 ? `Supprimez d’abord ses ${modelCount} modèle(s).` : undefined}
        />
      </form>
    </Drawer>
  )
}

/* ───────────── Pièces ───────────── */

function PartsTable({ parts, onEdit, onError }: { parts: Part[]; onEdit: (id: string) => void; onError: (e: unknown) => void }) {
  return (
    <>
      <p className="db-muted db-cat-hint">L’ordre est celui de la grille des pièces quand le réparateur commande.</p>
      <section className="db-card db-table-wrap">
        <table className="db-table">
          <thead>
            <tr>
              <th>Ordre</th>
              <th>Pièce</th>
              <th>Proposée</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {parts.map((p, i) => (
              <tr key={p.id} className={p.hidden ? 'is-hidden' : undefined}>
                <td>
                  <OrderButtons
                    name={p.name}
                    first={i === 0}
                    last={i === parts.length - 1}
                    onMove={(d) =>
                      void saveOrder(
                        'parts',
                        move(parts, i, d).map((x) => x.id),
                      ).catch(onError)
                    }
                  />
                </td>
                <td>
                  <span className="db-part">
                    <PartPhoto partId={p.id} photo={p.photo} size={40} />
                    <b>{p.name}</b>
                  </span>
                </td>
                <td>{p.hidden ? <span className="db-pill tone-muted">Retirée</span> : <span className="db-pill tone-ok">✓ Oui</span>}</td>
                <td className="num">
                  <button type="button" className="db-btn is-small" onClick={() => onEdit(p.id)}>
                    Modifier
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

function PartForm({ part, parts, onClose, onDone, onError }: FormProps & { part: Part | null; parts: Part[] }) {
  const isNew = !part
  const [name, setName] = useState(part?.name ?? '')
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | 'remove' | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => () => (photo && photo !== 'remove' ? URL.revokeObjectURL(photo.url) : undefined), [photo])
  const id = part?.id ?? slug(name, '_')
  const taken = isNew && !!id && parts.some((p) => p.id === id)
  const shownPhoto = photo === 'remove' ? null : (photo?.url ?? part?.photo ?? null)

  const save = async () => {
    const n = name.trim()
    if (!n || !id || taken) return
    setBusy(true)
    try {
      if (isNew) await setDoc(doc(db, 'parts', id), { name: n, icon: id, order: parts.length, photo: null, hidden: false })
      else await updateDoc(doc(db, 'parts', id), { name: n })
      if (photo === 'remove') await updateDoc(doc(db, 'parts', id), { photo: null })
      else if (photo) await updateDoc(doc(db, 'parts', id), { photo: await sendPhoto('parts', id, photo.blob) })
      onDone(isNew ? `${n} ajoutée` : `${n} enregistrée`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }
  const toggle = async () => {
    if (!part) return
    setBusy(true)
    try {
      await updateDoc(doc(db, 'parts', part.id), { hidden: !part.hidden })
      onDone(part.hidden ? `${part.name} de nouveau proposée` : `${part.name} retirée`)
    } catch (e) {
      setBusy(false)
      onError(e)
    }
  }
  return (
    <Drawer title={isNew ? 'Nouvelle pièce' : part.name} onClose={onClose}>
      <form
        className="db-form db-cat-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label>
          <span>Nom</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder="ex. Lentille caméra"
            autoFocus={isNew}
          />
          {taken && <small className="db-warn">Cette pièce existe déjà.</small>}
          <small>Court : 1 à 3 mots, c’est la légende sous l’image.</small>
        </label>
        <h3>Photo</h3>
        <div className="db-cat-photo">
          <PartPhoto partId={id || 'screen'} photo={shownPhoto} size={96} />
          <div>
            <PhotoButton
              onPick={(blob) => setPhoto({ blob, url: URL.createObjectURL(blob) })}
              onError={() => setProblem('Photo illisible.')}
            />
            {shownPhoto && (
              <button type="button" className="db-btn" onClick={() => setPhoto('remove')}>
                Retirer la photo
              </button>
            )}
            <small>Pièce seule, fond blanc ou détouré. Sans photo : l’icône dessinée.</small>
            {problem && <small className="db-warn">{problem}</small>}
          </div>
        </div>
        <FormActions busy={busy} disabled={taken || !id} />
        {part && (
          <div className="db-cat-retire">
            <p>
              {part.hidden
                ? 'Cette pièce n’est plus proposée aux réparateurs.'
                : 'Retirer : la pièce n’est plus proposée ; les anciennes demandes gardent son nom.'}
            </p>
            <button type="button" className={`db-btn${part.hidden ? ' is-ok' : ' is-no'}`} disabled={busy} onClick={() => void toggle()}>
              {part.hidden ? 'Proposer de nouveau' : 'Retirer la pièce'}
            </button>
          </div>
        )}
      </form>
    </Drawer>
  )
}

/* ───────────── Petits morceaux ───────────── */

function PhotoButton({ onPick, onError }: { onPick: (blob: Blob) => void; onError: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className={`db-btn${busy ? ' is-busy' : ''}`}>
      {busy ? 'Préparation…' : 'Choisir une photo'}
      <input
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          try {
            onPick(await preparePhoto(file))
          } catch (err) {
            console.error('[dashboard] photo', err)
            onError()
          } finally {
            setBusy(false)
          }
        }}
      />
    </label>
  )
}

function OrderButtons({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (delta: number) => void }) {
  return (
    <span className="db-order">
      <button
        type="button"
        className="db-icon-btn"
        disabled={first}
        aria-label={`Monter ${name}`}
        title="Monter"
        onClick={() => onMove(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className="db-icon-btn"
        disabled={last}
        aria-label={`Descendre ${name}`}
        title="Descendre"
        onClick={() => onMove(1)}
      >
        ↓
      </button>
    </span>
  )
}

function FormActions({
  busy,
  disabled,
  onDelete,
  deleteLabel,
  deleteBlocked,
}: {
  busy: boolean
  disabled?: boolean
  onDelete?: () => void
  deleteLabel?: string
  deleteBlocked?: string
}): ReactNode {
  return (
    <div className="db-cat-actions">
      <button type="submit" className="db-btn is-gold" disabled={busy || disabled}>
        {busy ? 'Enregistrement…' : 'Enregistrer'}
      </button>
      {onDelete && (
        <span className="db-cat-delete">
          <button type="button" className="db-btn is-danger" disabled={busy || !!deleteBlocked} onClick={onDelete}>
            {deleteLabel}
          </button>
          {deleteBlocked && <small>{deleteBlocked}</small>}
        </span>
      )}
    </div>
  )
}
