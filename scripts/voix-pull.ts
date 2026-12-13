// Rapatrie les enregistrements faits depuis l'écran admin « Voix » dans public/audio/wo/,
// pour qu'ils soient embarqués dans l'appli et vérifiés par `npm run check:voix`.
// Convertit aussi en .webm (Android) et .m4a (iPhone) si ffmpeg est installé.
// Usage : npm run voix:pull            (émulateurs)
//         SEED_PROD=1 GOOGLE_APPLICATION_CREDENTIALS=… npm run voix:pull   (prod)
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { PHRASES } from '../src/lib/phrases.ts'

const prod = !!process.env.SEED_PROD
if (!prod) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199'
}
const projectId = process.env.GCLOUD_PROJECT ?? (prod ? 'losoxlamaket' : 'demo-piecevite')
initializeApp({ projectId, storageBucket: process.env.STORAGE_BUCKET ?? `${projectId}.appspot.com` })

const OUT = join(new URL('..', import.meta.url).pathname, 'public/audio/wo')
mkdirSync(OUT, { recursive: true })
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

const phrases = PHRASES as Record<string, { wo: string; validated: boolean }>
const snap = await getFirestore().collection('voice').get()
const bucket = getStorage().bucket()
let pulled = 0
const textChanges: string[] = []

for (const d of snap.docs) {
  const v = d.data() as { wo?: string; validated?: boolean; recordedAt?: unknown; contentType?: string }
  const key = d.id
  if (!phrases[key]) continue
  if (v.wo && (v.wo !== phrases[key].wo || v.validated !== phrases[key].validated)) {
    textChanges.push(`  ${key}: { wo: ${JSON.stringify(v.wo)}, validated: ${!!v.validated} }`)
  }
  if (!v.recordedAt) continue
  const file = bucket.file(`audio/wo/${key}`)
  if (!(await file.exists())[0]) continue
  const [buf] = await file.download()
  const isMp4 = (v.contentType ?? '').includes('mp4')
  const primary = join(OUT, `${key}.${isMp4 ? 'm4a' : 'webm'}`)
  writeFileSync(primary, buf)
  pulled++
  if (hasFfmpeg) {
    const other = join(OUT, `${key}.${isMp4 ? 'webm' : 'm4a'}`)
    const args = isMp4 ? ['-c:a', 'libopus', '-b:a', '24k'] : ['-c:a', 'aac', '-b:a', '48k']
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', primary, ...args, other])
  }
}

console.log(
  `${pulled} enregistrement(s) rapatrié(s) dans public/audio/wo/${hasFfmpeg ? ' (+ conversion webm/m4a)' : ' — installez ffmpeg pour générer aussi l’autre format'}.`,
)
if (textChanges.length) {
  console.log('\nTextes modifiés dans l’écran Voix — à reporter dans src/lib/phrases.ts :')
  console.log(textChanges.join('\n'))
}
if (!existsSync(OUT)) process.exit(1)
