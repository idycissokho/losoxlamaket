// Appels à l'API d'identification (jamais d'appel IA depuis le client).
import { callable } from '../../lib/api'

export interface Candidate {
  modelId: string
  brandId: string
  name: string
  releaseYear: number | null
  camera: string | null
  confidence: number
}

/** Ce que l'IA reconnaît, même si le modèle n'est pas (encore) dans le catalogue. */
export interface Guess {
  brand: string
  name: string
  year: number | null
  confidence: number
}

/** Fiche courte « selon l'IA » (écran, batterie, puce, charge…). */
export interface Fact {
  label: string
  value: string
}

export interface IdentifyResponse {
  identificationId: string
  candidates: Candidate[]
  part: string | null
  clues: string[]
  commonParts: string[]
  guess: Guess | null
  facts: Fact[]
  unknown: boolean
  /** Photos qui restent aujourd'hui ; null : illimité (admin). */
  remaining: number | null
  mock?: boolean
}

const identifyFn = callable<{ image: string; mimeType: string; deviceId: string }, IdentifyResponse>('identifyPhone', {
  timeoutMs: 50_000,
})
const quotaFn = callable<{ deviceId: string }, { remaining: number | null; perDay: number }>('identifyQuota')

/** Identifiant tiré au hasard, gardé sur ce téléphone : compte les photos des visiteurs sans compte. */
function deviceId(): string {
  const KEY = 'pv.device'
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
  }
  return id
}

/** Photos qui restent aujourd'hui (2 par jour). */
export async function identifyQuota(): Promise<{ remaining: number | null; perDay: number }> {
  return quotaFn({ deviceId: deviceId() })
}
const confirmFn = callable<{ identificationId: string; modelId: string | null }, { ok: boolean }>('confirmIdentification')

export async function identifyPhone(input: { image: string; mimeType: string }): Promise<IdentifyResponse> {
  return identifyFn({ ...input, deviceId: deviceId() })
}

export async function confirmIdentification(input: { identificationId: string; modelId: string | null }): Promise<void> {
  await confirmFn(input)
}

export function fileToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
