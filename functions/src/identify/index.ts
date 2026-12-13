// identifyPhone : photo → 2-3 modèles probables (CLAUDE.md §9). Clé API uniquement côté serveur.
import { GoogleGenAI } from '@google/genai'
import { FieldValue } from 'firebase-admin/firestore'
import { defineSecret, defineString } from 'firebase-functions/params'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions/v2'
import { db } from '../lib/admin.js'
import { enforceRateLimit } from '../lib/rateLimit.js'
import { loadCatalog } from './catalog.js'
import { normalizeResult, parseImage, type IdentifyResult } from './normalize.js'
import { buildPrompt, RESPONSE_SCHEMA } from './prompt.js'

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')
const GEMINI_MODEL = defineString('GEMINI_MODEL', { default: 'gemini-2.5-flash' })
const IS_EMULATOR = process.env.FUNCTIONS_EMULATOR === 'true'

export interface IdentifyResponse extends IdentifyResult {
  identificationId: string
  mock?: boolean
}

export const identifyPhone = onCall(
  { region: 'europe-west1', secrets: [GEMINI_API_KEY], memory: '512MiB', timeoutSeconds: 30, maxInstances: 10, cors: true },
  async (req): Promise<IdentifyResponse> => {
    const image = parseImage(req.data)
    if (!image) throw new HttpsError('invalid-argument', 'Image manquante ou trop lourde (≤ 150 Ko).')

    // Accessible sans compte (visiteur) : limite plus stricte par IP.
    const uid = req.auth?.uid ?? null
    if (uid) await enforceRateLimit('identify', uid, 60, 60 * 60 * 1000)
    else await enforceRateLimit('identify-ip', req.rawRequest.ip ?? 'unknown', 15, 60 * 60 * 1000)

    const { models, parts } = await loadCatalog()
    if (!models.size) throw new HttpsError('failed-precondition', 'Catalogue vide.')

    let raw: unknown
    let mock = false
    const apiKey = IS_EMULATOR ? process.env.GEMINI_API_KEY : GEMINI_API_KEY.value()
    if (!apiKey) {
      if (!IS_EMULATOR) throw new HttpsError('internal', 'Service indisponible.')
      // Émulateur sans clé : réponse factice pour développer l'écran.
      logger.warn('[identifyPhone] GEMINI_API_KEY absente : réponse factice (émulateur).')
      raw = mockResponse([...models.keys()])
      mock = true
    } else {
      raw = await callGemini(apiKey, GEMINI_MODEL.value(), image, buildPrompt([...models.values()], [...parts]))
    }

    const result = normalizeResult(raw, models, parts)
    const ref = db.collection('identifications').doc()
    await ref.set({
      uid,
      candidates: result.candidates.map(({ modelId, confidence }) => ({ modelId, confidence })),
      part: result.part,
      unknown: result.unknown,
      model: mock ? 'mock' : GEMINI_MODEL.value(),
      chosenModelId: null,
      createdAt: FieldValue.serverTimestamp(),
    })
    return { ...result, identificationId: ref.id, ...(mock && { mock }) }
  },
)

/** Le réparateur confirme (ou corrige) le modèle : journalisé pour mesurer la précision. */
export const confirmIdentification = onCall({ region: 'europe-west1', maxInstances: 10, cors: true }, async (req) => {
  const { identificationId, modelId } = (req.data ?? {}) as { identificationId?: unknown; modelId?: unknown }
  if (typeof identificationId !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(identificationId)) {
    throw new HttpsError('invalid-argument', 'identificationId invalide.')
  }
  if (modelId !== null && typeof modelId !== 'string') throw new HttpsError('invalid-argument', 'modelId invalide.')
  const { models } = await loadCatalog()
  if (typeof modelId === 'string' && !models.has(modelId)) throw new HttpsError('invalid-argument', 'Modèle inconnu.')

  const ref = db.doc(`identifications/${identificationId}`)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpsError('not-found', 'Identification introuvable.')
    const d = snap.data()!
    if (d.uid && d.uid !== req.auth?.uid) throw new HttpsError('permission-denied', 'Non autorisé.')
    if (d.chosenModelId !== null) throw new HttpsError('already-exists', 'Déjà confirmé.')
    const top = (d.candidates as { modelId: string }[])[0]?.modelId ?? null
    tx.update(ref, {
      chosenModelId: modelId ?? 'other',
      correct: modelId !== null && modelId === top,
      confirmedAt: FieldValue.serverTimestamp(),
    })
  })
  return { ok: true }
})

async function callGemini(apiKey: string, model: string, image: { data: string; mimeType: string }, prompt: string): Promise<unknown> {
  const ai = new GoogleGenAI({ apiKey })
  try {
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: prompt }] }],
      config: { responseMimeType: 'application/json', responseJsonSchema: RESPONSE_SCHEMA, temperature: 0.2 },
    })
    return JSON.parse(res.text ?? '{}')
  } catch (e) {
    logger.error('[identifyPhone] Gemini', e)
    throw new HttpsError('unavailable', 'Analyse impossible, réessayez.')
  }
}

function mockResponse(ids: string[]): unknown {
  const pick = (needle: string) => ids.find((id) => id.includes(needle)) ?? ids[0]
  return {
    candidates: [
      { modelId: pick('iphone-xr'), confidence: 0.72 },
      { modelId: pick('iphone-11'), confidence: 0.21 },
      { modelId: pick('iphone-8'), confidence: 0.05 },
    ],
    part: 'back_glass',
    clues: ['Un seul objectif en haut à gauche', 'Bords en aluminium', 'Pas de capteur au dos'],
  }
}
