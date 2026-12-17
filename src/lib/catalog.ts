// Catalogue lu depuis Firestore (jamais en dur : CLAUDE.md §8). Seed : scripts/seed-catalog.ts
import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from './firebase'
import type { Brand } from '../components/BrandBadge'

export function useBrands(): { brands: Brand[]; loading: boolean } {
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'brands'), orderBy('order')),
        (snap) => {
          setBrands(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Brand, 'id'>) })))
          setLoading(false)
        },
        (err) => {
          console.error('[catalog] marques', err)
          setLoading(false)
        },
      ),
    [],
  )
  return { brands, loading }
}

export interface Model {
  id: string
  brandId: string
  name: string
  releaseYear: number | null
  camera: string | null
  requestCount: number
  /** Photo du dos, détourée (WebP), ex. « /phones/apple-iphone-xr.webp ». Absente : silhouette SVG. */
  photo?: string | null
  aliases?: string[]
  /** Pièces souvent changées sur ce modèle (choisies dans le tableau de bord). */
  commonParts?: string[]
}

export interface Part {
  id: string
  name: string
  order: number
  /** Photo de la pièce, détourée (WebP). Absente : icône dessinée. */
  photo?: string | null
  /** Retirée par l'admin : plus proposée, mais son nom reste pour les anciennes demandes. */
  hidden?: boolean
}

/** Modèles d'une marque, les plus demandés en premier (§7.2). */
export function useModels(brandId: string | null): { models: Model[]; loading: boolean } {
  const [state, setState] = useState<{ brandId: string | null; models: Model[] }>({ brandId: null, models: [] })
  useEffect(() => {
    if (!brandId) return
    return onSnapshot(
      query(collection(db, 'models'), where('brandId', '==', brandId), orderBy('requestCount', 'desc')),
      (snap) => setState({ brandId, models: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Model, 'id'>) })) }),
      (err) => console.error('[catalog] modèles', err),
    )
  }, [brandId])
  const ready = state.brandId === brandId
  return { models: ready ? state.models : [], loading: !!brandId && !ready }
}

/** Pièces proposées aux réparateurs ; `all` : aussi celles retirées (tableau de bord). */
export function useParts(opts: { all?: boolean } = {}): Part[] {
  const all = !!opts.all
  const [parts, setParts] = useState<Part[]>([])
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'parts'), orderBy('order')),
        (snap) => setParts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Part, 'id'>) })).filter((pt) => all || !pt.hidden)),
        (err) => console.error('[catalog] pièces', err),
      ),
    [all],
  )
  return parts
}

export async function getModel(id: string): Promise<Model | null> {
  const snap = await getDoc(doc(db, 'models', id))
  return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Model, 'id'>) } : null
}

// Un modèle n'est lu qu'une fois par session, même s'il apparaît sur plusieurs cartes (données mobiles chères).
const modelCache = new Map<string, Promise<Model | null>>()

/** Modèle du catalogue (photo, bloc caméra) pour un id ; null si absent ou « Autre ». */
export function useModel(id: string | null | undefined): Model | null {
  const [state, setState] = useState<{ id: string; model: Model | null } | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    let pending = modelCache.get(id)
    if (!pending) {
      pending = getModel(id).catch((e) => {
        console.error('[catalog] modèle', e)
        modelCache.delete(id)
        return null
      })
      modelCache.set(id, pending)
    }
    void pending.then((model) => alive && setState({ id, model }))
    return () => {
      alive = false
    }
  }, [id])
  return id && state?.id === id ? state.model : null
}

// Tout le catalogue des modèles, lu une fois par session (page « Rechercher »).
let allModels: Promise<Model[]> | null = null

export function useAllModels(): { models: Model[]; loading: boolean } {
  const [models, setModels] = useState<Model[] | null>(null)
  useEffect(() => {
    let alive = true
    if (!allModels) {
      allModels = getDocs(query(collection(db, 'models'), orderBy('requestCount', 'desc')))
        .then((snap) => snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Model, 'id'>) })))
        .catch((e) => {
          console.error('[catalog] tous les modèles', e)
          allModels = null
          return []
        })
    }
    void allModels.then((m) => alive && setModels(m))
    return () => {
      alive = false
    }
  }, [])
  return { models: models ?? [], loading: models === null }
}
