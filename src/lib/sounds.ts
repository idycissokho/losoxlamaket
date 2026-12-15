// Sons d'alerte, synthétisés (pas de fichier à télécharger : utile en 3G).
// Sons distincts par événement (CLAUDE.md §10.4) + vibration (§6.7).

export type SoundName = 'newRequest' | 'offer' | 'course' | 'delivered' | 'success' | 'error' | 'tap'

type Note = [freq: number, start: number, dur: number]

const SOUNDS: Record<SoundName, { notes: Note[]; wave: OscillatorType; vibrate: number[] }> = {
  // Alarme boutiquier : trois doubles bips aigus, bien audibles dans le bruit du marché.
  newRequest: {
    wave: 'square',
    vibrate: [200, 100, 200, 100, 200],
    notes: [
      [988, 0, 0.12],
      [1319, 0.14, 0.12],
      [988, 0.4, 0.12],
      [1319, 0.54, 0.12],
      [988, 0.8, 0.12],
      [1319, 0.94, 0.12],
    ],
  },
  offer: {
    wave: 'triangle',
    vibrate: [120, 60, 120],
    notes: [
      [659, 0, 0.14],
      [880, 0.16, 0.22],
    ],
  },
  course: {
    wave: 'square',
    vibrate: [300, 120, 300],
    notes: [
      [784, 0, 0.1],
      [784, 0.14, 0.1],
      [1047, 0.28, 0.3],
    ],
  },
  delivered: {
    wave: 'triangle',
    vibrate: [80, 50, 80, 50, 200],
    notes: [
      [523, 0, 0.12],
      [659, 0.12, 0.12],
      [784, 0.24, 0.12],
      [1047, 0.36, 0.35],
    ],
  },
  success: {
    wave: 'triangle',
    vibrate: [60],
    notes: [
      [784, 0, 0.1],
      [1175, 0.1, 0.2],
    ],
  },
  error: {
    wave: 'sawtooth',
    vibrate: [80, 60, 80, 60, 80],
    notes: [
      [220, 0, 0.18],
      [175, 0.2, 0.28],
    ],
  },
  tap: { wave: 'sine', vibrate: [15], notes: [[1200, 0, 0.04]] },
}

let ctx: AudioContext | null = null
function getCtx(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  ctx = AC ? new AC() : null
  return ctx
}

/** À appeler lors d'un toucher (bouton « Activer l'alarme ») : débloque le son. */
export function unlockSounds() {
  const c = getCtx()
  if (c && c.state === 'suspended') void c.resume()
}

// ── Réglage « Son » (alarmes, bips) : activé par défaut ; coupé, il reste la vibration. ──
const SOUND_KEY = 'pv.sound'
export function isSoundOn(): boolean {
  return localStorage.getItem(SOUND_KEY) !== 'off'
}
export function setSoundOn(on: boolean) {
  localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
}

export function vibrate(pattern: number[]) {
  if ('vibrate' in navigator) navigator.vibrate(pattern)
}

/** Joue le son ; la promesse se résout à la fin du son. */
export function playSound(name: SoundName): Promise<void> {
  const def = SOUNDS[name]
  vibrate(def.vibrate)
  if (!isSoundOn()) return Promise.resolve()
  const c = getCtx()
  if (!c) return Promise.resolve()
  if (c.state === 'suspended') void c.resume()
  const t0 = c.currentTime + 0.02
  let end = 0
  for (const [freq, start, dur] of def.notes) {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = def.wave
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0, t0 + start)
    gain.gain.linearRampToValueAtTime(0.25, t0 + start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + start + dur)
    osc.connect(gain).connect(c.destination)
    osc.start(t0 + start)
    osc.stop(t0 + start + dur + 0.02)
    end = Math.max(end, start + dur)
  }
  return new Promise((r) => setTimeout(r, end * 1000 + 60))
}

export function isSoundUnlocked(): boolean {
  return !!ctx && ctx.state === 'running'
}
