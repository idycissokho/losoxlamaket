// Enregistrement audio court (nom : 2 s ; notes vocales : ≤ 30 s), format léger.

export function pickAudioMime(): string {
  const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']
  return types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

export interface Recording {
  blob: Blob
  url: string
}

/** Enregistre pendant `ms` millisecondes (arrêt automatique). */
export async function recordFor(ms: number, onStart?: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  const mimeType = pickAudioMime()
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 24000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  return new Promise((resolve, reject) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
      resolve({ blob, url: URL.createObjectURL(blob) })
    }
    rec.onerror = () => reject(new Error('recording failed'))
    rec.start()
    onStart?.()
    setTimeout(() => rec.state !== 'inactive' && rec.stop(), ms)
  })
}

export interface ActiveRecording {
  /** Arrête et renvoie l'enregistrement. */
  stop: () => Promise<Recording>
  /** Promesse résolue à l'arrêt (manuel ou automatique à `maxMs`). */
  done: Promise<Recording>
}

/** Note vocale : démarre, s'arrête au toucher ou automatiquement à `maxMs` (≤ 30 s). */
export async function startRecording(maxMs = 30_000): Promise<ActiveRecording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  const mimeType = pickAudioMime()
  const rec = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 24000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<Recording>((resolve, reject) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
      resolve({ blob, url: URL.createObjectURL(blob) })
    }
    rec.onerror = () => reject(new Error('recording failed'))
  })
  rec.start()
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs)
  const stop = () => {
    clearTimeout(timer)
    if (rec.state !== 'inactive') rec.stop()
    return done
  }
  return { stop, done }
}
