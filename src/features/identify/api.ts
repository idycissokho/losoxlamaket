// Appels aux Cloud Functions d'identification (jamais d'appel IA depuis le client).
import { httpsCallable } from 'firebase/functions'
import { functions } from '../../lib/firebase'

export interface Candidate {
  modelId: string
  brandId: string
  name: string
  releaseYear: number | null
  camera: string | null
  confidence: number
}

export interface IdentifyResponse {
  identificationId: string
  candidates: Candidate[]
  part: string | null
  clues: string[]
  commonParts: string[]
  unknown: boolean
  mock?: boolean
}

const identifyFn = httpsCallable<{ image: string; mimeType: string }, IdentifyResponse>(functions, 'identifyPhone', { timeout: 30_000 })
const confirmFn = httpsCallable<{ identificationId: string; modelId: string | null }, { ok: boolean }>(functions, 'confirmIdentification')

export async function identifyPhone(input: { image: string; mimeType: string }): Promise<IdentifyResponse> {
  return (await identifyFn(input)).data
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
