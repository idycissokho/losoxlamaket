// Validation de la réponse du modèle de vision contre le catalogue (CLAUDE.md §9).
// L'agent propose, il ne décide jamais : on garde au plus 3 candidats connus du catalogue.

export interface CatalogModel {
  id: string
  brandId: string
  name: string
  releaseYear: number | null
  commonParts: string[]
  camera: string | null
}

export interface Candidate {
  modelId: string
  brandId: string
  name: string
  releaseYear: number | null
  camera: string | null
  confidence: number
}

export interface IdentifyResult {
  candidates: Candidate[]
  part: string | null
  clues: string[]
  commonParts: string[]
  /** Aucun modèle du catalogue reconnu : « Autre / je ne sais pas ». */
  unknown: boolean
}

export const MAX_CANDIDATES = 3
export const DEFAULT_COMMON_PARTS = ['screen', 'battery', 'charging_port']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function normalizeResult(raw: unknown, models: Map<string, CatalogModel>, partIds: Set<string>): IdentifyResult {
  const obj = isObj(raw) ? raw : {}
  const rawCandidates = Array.isArray(obj.candidates) ? obj.candidates : []

  const seen = new Set<string>()
  const candidates: Candidate[] = []
  for (const c of rawCandidates) {
    if (!isObj(c) || typeof c.modelId !== 'string') continue
    const m = models.get(c.modelId)
    if (!m || seen.has(m.id)) continue
    seen.add(m.id)
    const conf = typeof c.confidence === 'number' && Number.isFinite(c.confidence) ? c.confidence : 0
    candidates.push({
      modelId: m.id,
      brandId: m.brandId,
      name: m.name,
      releaseYear: m.releaseYear,
      camera: m.camera,
      confidence: Math.round(Math.min(1, Math.max(0, conf)) * 100) / 100,
    })
  }
  candidates.sort((a, b) => b.confidence - a.confidence)
  const top = candidates.slice(0, MAX_CANDIDATES)

  const part = typeof obj.part === 'string' && partIds.has(obj.part) ? obj.part : null
  const clues = (Array.isArray(obj.clues) ? obj.clues : [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().slice(0, 80))
    .slice(0, 4)

  const best = top[0] ? models.get(top[0].modelId) : undefined
  const commonParts = (best?.commonParts.length ? best.commonParts : DEFAULT_COMMON_PARTS).filter((p) => partIds.has(p))

  return { candidates: top, part, clues, commonParts, unknown: top.length === 0 }
}

/** Retire un éventuel préfixe data: et vérifie que l'image est du base64 raisonnable (≤ 300 Ko). */
export function parseImage(input: unknown): { data: string; mimeType: string } | null {
  if (!isObj(input) || typeof input.image !== 'string') return null
  const mimeType = typeof input.mimeType === 'string' && /^image\/(jpeg|png|webp)$/.test(input.mimeType) ? input.mimeType : 'image/jpeg'
  const data = input.image.replace(/^data:image\/\w+;base64,/, '')
  if (data.length < 100 || data.length > 400_000 || !/^[A-Za-z0-9+/]+=*$/.test(data)) return null
  return { data, mimeType }
}
