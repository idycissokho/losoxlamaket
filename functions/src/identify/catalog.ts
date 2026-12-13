// Catalogue chargé depuis Firestore, gardé 10 min en mémoire par instance.
import { db } from '../lib/admin.js'
import type { CatalogModel } from './normalize.js'

const TTL_MS = 10 * 60 * 1000
let cache: { at: number; models: Map<string, CatalogModel>; parts: Set<string> } | null = null

export async function loadCatalog() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache
  const [modelsSnap, partsSnap] = await Promise.all([db.collection('models').get(), db.collection('parts').get()])
  const models = new Map<string, CatalogModel>()
  for (const d of modelsSnap.docs) {
    const v = d.data()
    models.set(d.id, {
      id: d.id,
      brandId: String(v.brandId ?? ''),
      name: String(v.name ?? d.id),
      releaseYear: typeof v.releaseYear === 'number' ? v.releaseYear : null,
      camera: typeof v.camera === 'string' ? v.camera : null,
      commonParts: Array.isArray(v.commonParts) ? v.commonParts.filter((p: unknown) => typeof p === 'string') : [],
    })
  }
  cache = { at: Date.now(), models, parts: new Set(partsSnap.docs.map((d) => d.id)) }
  return cache
}
