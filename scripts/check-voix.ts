// npm run check:voix — CLAUDE.md §6 bis.
// Liste chaque clé de phrase utilisée dans le code (`p('clé')`, plus les chiffres 0-9)
// et échoue s'il manque l'enregistrement wolof public/audio/wo/{clé}.webm.
// Signale aussi les textes wolof non validés et les fichiers .m4a (iPhone ancien) manquants.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DIGIT_KEYS, PHRASES } from '../src/lib/phrases.ts'

const ROOT = new URL('..', import.meta.url).pathname
const SRC = join(ROOT, 'src')
const AUDIO = join(ROOT, 'public/audio/wo')
const strict = process.argv.includes('--strict') // échoue aussi sur validated: false

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(f) ? [p] : []
  })
}

const used = new Map<string, Set<string>>()
const USE_RE = /\bp\(\s*['"`]([\w-]+)['"`]\s*\)|\bphrase=["']([\w-]+)["']/g
for (const file of walk(SRC)) {
  if (file.endsWith('lib/phrases.ts')) continue
  const txt = readFileSync(file, 'utf8')
  for (const m of txt.matchAll(USE_RE)) {
    const key = m[1] ?? m[2]
    if (!used.has(key)) used.set(key, new Set())
    used.get(key)!.add(relative(ROOT, file))
  }
}
for (const d of DIGIT_KEYS) if (!used.has(d)) used.set(d, new Set(['(chiffres)']))

const phrases = PHRASES as Record<string, { wo: string; fr: string; validated: boolean }>
const unknown: string[] = []
const missing: string[] = []
const missingM4a: string[] = []
const unvalidated: string[] = []

for (const key of [...used.keys()].sort()) {
  if (!phrases[key]) {
    unknown.push(key)
    continue
  }
  if (!existsSync(join(AUDIO, `${key}.webm`))) missing.push(key)
  if (!existsSync(join(AUDIO, `${key}.m4a`))) missingM4a.push(key)
  if (!phrases[key].validated) unvalidated.push(key)
}
const unused = Object.keys(phrases).filter((k) => !used.has(k))

const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`
const green = (s: string) => `\x1b[32m${s}\x1b[0m`

console.log(`check:voix — ${used.size} clés utilisées, ${Object.keys(phrases).length} définies dans src/lib/phrases.ts\n`)
if (unknown.length) {
  console.log(red(`✗ Clés utilisées mais absentes de phrases.ts (${unknown.length}) :`))
  for (const k of unknown) console.log(`   ${k}  ← ${[...used.get(k)!].join(', ')}`)
}
if (missing.length) {
  console.log(red(`✗ Enregistrements wolof manquants (${missing.length}) dans public/audio/wo/ :`))
  for (const k of missing) console.log(`   ${k}.webm   « ${phrases[k].wo} »`)
}
if (missingM4a.length) console.log(yellow(`⚠ ${missingM4a.length} fichier(s) .m4a manquant(s) (iPhone sans WebM/Opus).`))
if (unvalidated.length)
  console.log(yellow(`⚠ ${unvalidated.length} texte(s) wolof non validé(s) par un locuteur du marché (validated: false).`))
if (unused.length) console.log(`ℹ Clés définies mais non utilisées : ${unused.join(', ')}`)

const fail = unknown.length > 0 || missing.length > 0 || (strict && unvalidated.length > 0)
console.log(fail ? red('\nÉCHEC : l’application doit parler wolof.') : green('\nOK : chaque phrase a sa voix wolof.'))
process.exit(fail ? 1 : 0)
