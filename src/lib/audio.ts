// File d'annonces vocales wolof (CLAUDE.md §6 bis).
// Une annonce = une suite de morceaux enregistrés, enchaînés :
//   annonce([p('nouvelle'), { tech: 'écran' }, { tech: 'iPhone XR' }, p('bereb'), { digits: '32' }])
// Un nouvel événement coupe l'annonce en cours ; l'alarme sonne d'abord, l'annonce suit.
import { PHRASES, type PhraseKey } from './phrases'
import { playSound, type SoundName } from './sounds'
import { mediaUrl } from './api'
import { VOICE_ENABLED } from './features'

export type Segment =
  | PhraseKey
  | { digits: string } // lu chiffre par chiffre : place, code
  | { name: string } // uid : nom enregistré à l'inscription
  | { tech: string } // mot technique (écran, iPhone 15…) : affiché ; lu quand il sera enregistré
  | { amount: number } // montant : affiché en gros, pas encore lu (module de nombres wolof à venir)

export interface Subtitle {
  wo: string
  fr: string
}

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
// Dernier sous-titre : reste affiché en bas de l'écran jusqu'au suivant.
let current: { sub: Subtitle; segments: Segment[] } | null = null
function emitSubtitle(s: Subtitle | null) {
  listeners.forEach((fn) => fn(s))
}
export function currentSubtitle(): Subtitle | null {
  return current?.sub ?? null
}

// ── Bulle d'erreur (voix retirée : le texte remplace la phrase) ───────
type ToastListener = (text: string) => void
const toastListeners = new Set<ToastListener>()
export function onToast(fn: ToastListener): () => void {
  toastListeners.add(fn)
  return () => toastListeners.delete(fn)
}

// ── Lecture en cours (pour animer le bouton haut-parleur) ───────────────
type PlayingListener = (playing: boolean) => void
const playingListeners = new Set<PlayingListener>()
export function onPlaying(fn: PlayingListener): () => void {
  playingListeners.add(fn)
  return () => playingListeners.delete(fn)
}
let playing = false
export function isPlaying(): boolean {
  return playing
}
function emitPlaying(on: boolean) {
  playing = on
  playingListeners.forEach((fn) => fn(on))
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
let audioUnlocked = false
/** Une seule fois (premier toucher) : rejoué ensuite, il couperait l'annonce en cours. */
export function unlockAudio() {
  if (!player || audioUnlocked) return
  audioUnlocked = true
  player.muted = true
  player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
  player
    .play()
    .catch(() => {})
    .finally(() => {
      player.muted = false
    })
}

export function stop() {
  generation++
  player?.pause()
  emitPlaying(false)
}

/**
 * Annonce : affiche le texte wolof en bas de l'écran et le lit (enregistrements wolof uniquement).
 * Coupe l'annonce en cours.
 * @param alarm son d'alerte joué avant la voix
 * @param silent texte affiché seulement : la lecture se fait en touchant le haut-parleur
 * @param force lire même si le réglage « Voix » est coupé (toucher explicite du haut-parleur)
 */
export async function announce(segments: Segment[], opts: { alarm?: SoundName; silent?: boolean; force?: boolean } = {}) {
  stop()
  const gen = generation
  current = { sub: subtitleOf(segments), segments }
  emitSubtitle(current.sub)
  if (!VOICE_ENABLED) {
    // Voix retirée de cette version : l'alarme seule, et le texte d'une erreur en bulle.
    const text = current.sub.fr
    if (opts.alarm === 'error') toastListeners.forEach((fn) => fn(text))
    if (opts.alarm) await playSound(opts.alarm)
    return
  }
  if (opts.alarm) await playSound(opts.alarm)
  if (gen !== generation || opts.silent || !(opts.force || isVoiceOn())) return
  emitPlaying(true)
  for (const seg of expand(segments)) {
    if (gen !== generation) return
    await playSegment(seg)
  }
  if (gen === generation) emitPlaying(false)
}

/** Relit le texte affiché en bas de l'écran. */
export function replay() {
  if (current) void announce(current.segments, { force: true })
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
    warnMissing(a.key)
    return
  }
  if ('name' in a) {
    const url = await remoteUrl(`audio/noms/${a.name}`)
    if (url) await playUrl(url)
  }
  // Mots techniques et montants : affichés seulement, en attendant leurs enregistrements.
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
      const res = await fetch(mediaUrl(path))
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

/** Enregistrement wolof manquant : silence (jamais de voix française, §6 bis), signalé dans la console. */
function warnMissing(key: PhraseKey) {
  if (missingWarned.has(key)) return
  missingWarned.add(key)
  console.warn(`[voix] Enregistrement wolof manquant : public/audio/wo/${key}.${EXT}`)
}
