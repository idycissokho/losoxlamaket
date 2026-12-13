// File d'annonces vocales wolof (CLAUDE.md §6 bis).
// Une annonce = une suite de morceaux enregistrés, enchaînés :
//   annonce([p('nouvelle'), { tech: 'écran' }, { tech: 'iPhone XR' }, p('bereb'), { digits: '32' }])
// Un nouvel événement coupe l'annonce en cours ; l'alarme sonne d'abord, l'annonce suit.
import { getDownloadURL, ref } from 'firebase/storage'
import { PHRASES, type PhraseKey } from './phrases'
import { playSound, type SoundName } from './sounds'
import { storage } from './firebase'

export type Segment =
  | PhraseKey
  | { digits: string } // lu chiffre par chiffre : place, code
  | { name: string } // uid : nom enregistré à l'inscription
  | { tech: string } // mot technique dit en français au marché (écran, iPhone 15…)
  | { amount: number } // montant : en français en attendant le module de nombres wolof

export interface Subtitle {
  wo: string
  fr: string
}

const IS_DEV = import.meta.env.DEV
const VOICE_KEY = 'pv.voice'

// ── Réglage « Voix » (activé par défaut) ─────────────────────────────────
export function isVoiceOn(): boolean {
  return localStorage.getItem(VOICE_KEY) !== 'off'
}
export function setVoiceOn(on: boolean) {
  localStorage.setItem(VOICE_KEY, on ? 'on' : 'off')
  if (!on) stop()
}

// ── Sous-titres ──────────────────────────────────────────────────────────
type SubtitleListener = (s: Subtitle | null) => void
const listeners = new Set<SubtitleListener>()
export function onSubtitle(fn: SubtitleListener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emitSubtitle(s: Subtitle | null) {
  listeners.forEach((fn) => fn(s))
}

export function subtitleOf(segments: Segment[]): Subtitle {
  const wo: string[] = []
  const fr: string[] = []
  for (const s of segments) {
    if (typeof s === 'string') {
      wo.push(PHRASES[s].wo)
      fr.push(PHRASES[s].fr)
    } else if ('digits' in s) {
      wo.push(s.digits)
      fr.push(s.digits)
    } else if ('tech' in s) {
      wo.push(s.tech)
      fr.push(s.tech)
    } else if ('amount' in s) {
      const txt = `${s.amount.toLocaleString('fr-FR')} F`
      wo.push(txt)
      fr.push(txt)
    } else {
      wo.push('…')
      fr.push('…')
    }
  }
  return { wo: wo.join(' '), fr: fr.join(' ') }
}

// ── Lecteur ──────────────────────────────────────────────────────────────
// Un seul élément <audio>, réutilisé : nécessaire sur iOS une fois « déverrouillé ».
const player = typeof Audio !== 'undefined' ? new Audio() : null
const EXT = player && player.canPlayType('audio/webm; codecs=opus') ? 'webm' : 'm4a'
let generation = 0
const remoteUrlCache = new Map<string, string | null>()
const missingWarned = new Set<string>()

/** À appeler lors d'un premier toucher : les navigateurs bloquent le son sinon. */
export function unlockAudio() {
  if (!player) return
  player.muted = true
  player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
  player
    .play()
    .catch(() => {})
    .finally(() => {
      player.muted = false
    })
  if ('speechSynthesis' in window) speechSynthesis.getVoices()
}

export function stop() {
  generation++
  player?.pause()
  if ('speechSynthesis' in window) speechSynthesis.cancel()
  emitSubtitle(null)
}

/**
 * Joue une annonce. Coupe l'annonce en cours.
 * @param alarm son d'alerte joué avant la voix
 */
export async function announce(segments: Segment[], opts: { alarm?: SoundName } = {}) {
  stop()
  const gen = generation
  if (opts.alarm) await playSound(opts.alarm)
  if (gen !== generation) return
  emitSubtitle(subtitleOf(segments))
  if (isVoiceOn()) {
    for (const seg of expand(segments)) {
      if (gen !== generation) return
      await playSegment(seg)
    }
  }
  if (gen !== generation) return
  // Laisser le sous-titre lisible un instant après la voix.
  setTimeout(() => gen === generation && emitSubtitle(null), 2500)
}

type Atom = { key: PhraseKey } | { name: string } | { tech: string } | { amount: number }

function expand(segments: Segment[]): Atom[] {
  const out: Atom[] = []
  for (const s of segments) {
    if (typeof s === 'string') out.push({ key: s })
    else if ('digits' in s) {
      for (const ch of s.digits) if (/\d/.test(ch)) out.push({ key: `d${ch}` as PhraseKey })
    } else out.push(s)
  }
  return out
}

async function playSegment(a: Atom): Promise<void> {
  if ('key' in a) {
    // 1. fichier embarqué dans l'appli (public/audio/wo) ; 2. enregistrement de l'écran admin (Storage).
    if (await playUrl(`/audio/wo/${a.key}.${EXT}`)) return
    const remote = await remoteUrl(`audio/wo/${a.key}`)
    if (remote && (await playUrl(remote))) return
    await fallback(a.key)
    return
  }
  if ('name' in a) {
    const url = await remoteUrl(`audio/noms/${a.name}`)
    if (url) await playUrl(url)
    return
  }
  if ('tech' in a) return speakFr(a.tech)
  return speakFr(`${a.amount} francs`)
}

function playUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!player) return resolve(false)
    const done = (ok: boolean) => {
      player.onended = player.onerror = null
      resolve(ok)
    }
    player.onended = () => done(true)
    player.onerror = () => done(false)
    player.src = url
    player.play().catch(() => done(false))
  })
}

/** URL Storage mise en mémoire, et fichier mis en cache sur le téléphone (connexion faible). */
const REMOTE_CACHE = 'pv-audio-remote-v1'
async function remoteUrl(path: string): Promise<string | null> {
  if (remoteUrlCache.has(path)) return remoteUrlCache.get(path)!
  let url: string | null = null
  try {
    const cache = 'caches' in window ? await caches.open(REMOTE_CACHE) : null
    const hit = await cache?.match(path)
    if (hit) url = URL.createObjectURL(await hit.blob())
    else {
      const download = await getDownloadURL(ref(storage, path))
      const res = await fetch(download)
      if (res.ok) {
        const blob = await res.blob()
        await cache?.put(path, new Response(blob, { headers: { 'content-type': blob.type } }))
        url = URL.createObjectURL(blob)
      }
    }
  } catch {
    url = null
  }
  remoteUrlCache.set(path, url)
  return url
}

/** À appeler après un nouvel enregistrement (écran admin). */
export async function forgetRemote(path: string) {
  remoteUrlCache.delete(path)
  if ('caches' in window) await (await caches.open(REMOTE_CACHE)).delete(path)
}

/** Enregistrement wolof manquant. */
function fallback(key: PhraseKey): Promise<void> | void {
  if (!missingWarned.has(key)) {
    missingWarned.add(key)
    const msg = `[voix] Enregistrement wolof manquant : public/audio/wo/${key}.${EXT}`
    if (IS_DEV) console.warn(`${msg} — lecture française de secours (développement uniquement).`)
    else console.error(msg)
  }
  // §6 bis : jamais de voix française de secours en production.
  if (IS_DEV) return speakFr(PHRASES[key].fr)
}

function speakFr(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'fr-FR'
    u.rate = 1
    u.onend = u.onerror = () => resolve()
    speechSynthesis.speak(u)
    // Garde-fou : certains Android ne déclenchent jamais onend.
    setTimeout(resolve, 600 + text.length * 90)
  })
}
