// Appels à l'API PièceVite (FastAPI, dossier backend/) : remplace les Cloud Functions et Storage,
// pour rester sur l'offre gratuite de Firebase. Toute logique d'attribution, de code ou d'IA passe par là.
import { FirebaseError } from 'firebase/app'
import { auth } from './firebase'

const env = import.meta.env
/** URL de l'API : VITE_API_URL en production ; en développement, même machine, port 8000. */
export const API_URL = (env.VITE_API_URL || `http://${location.hostname}:8000`).replace(/\/$/, '')

async function authHeader(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** Erreur au format des Cloud Functions (« functions/already-exists »…) : les écrans gardent leurs tests. */
async function toError(res: Response): Promise<FirebaseError> {
  const body = (await res.json().catch(() => null)) as { error?: { status?: string; message?: string } } | null
  return new FirebaseError(`functions/${body?.error?.status ?? 'internal'}`, body?.error?.message ?? res.statusText)
}

/** Appel « callable » : POST /api/{name} → result. */
export async function callApi<I, O>(name: string, data: I, opts: { timeoutMs?: number } = {}): Promise<O> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ data }),
      // L'hébergement gratuit endort l'API : le premier appel peut prendre ~60 s.
      signal: AbortSignal.timeout(opts.timeoutMs ?? 75_000),
    })
  } catch (e) {
    throw new FirebaseError('functions/unavailable', e instanceof Error ? e.message : 'Réseau indisponible')
  }
  if (!res.ok) throw await toError(res)
  return ((await res.json()) as { result: O }).result
}

export const callable =
  <I, O>(name: string, opts?: { timeoutMs?: number }) =>
  (data: I) =>
    callApi<I, O>(name, data, opts)

/** Envoie un fichier (photo, note vocale, voix wolof) ; renvoie son URL publique. */
export async function uploadMedia(path: string, blob: Blob, contentType: string): Promise<string> {
  const res = await fetch(`${API_URL}/api/media/${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': contentType, ...(await authHeader()) },
    body: blob,
  })
  if (!res.ok) throw await toError(res)
  const { version } = (await res.json()) as { version: number }
  return `${mediaUrl(path)}?v=${version}`
}

export function mediaUrl(path: string): string {
  return `${API_URL}/media/${path}`
}

/** Prévient le serveur d'un document écrit par l'appli (remplace les déclencheurs Firestore).
 *  Sans réseau, la tâche planifiée et l'acceptation d'offre rattrapent l'essentiel : on n'échoue pas. */
export async function notifyServer(name: 'requestCreated' | 'offerCreated' | 'courseTick', data: Record<string, string>): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await callApi(name, data, { timeoutMs: 90_000 })
      return
    } catch (e) {
      console.warn(`[api] ${name} (essai ${attempt + 1})`, e)
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)))
    }
  }
}

/** Réveille l'API dès l'ouverture de l'appli, pendant que l'utilisateur regarde l'écran. */
export function wakeApi(): void {
  void fetch(`${API_URL}/healthz`, { cache: 'no-store' }).catch(() => {})
}
