// Remplit le catalogue (marques, pièces, quelques modèles) dans l'émulateur Firestore.
// Usage : npm run seed   (émulateurs démarrés). L'admin enrichira ensuite depuis l'appli.
// Pour la prod : GOOGLE_APPLICATION_CREDENTIALS=… SEED_PROD=1 node scripts/seed-catalog.ts
import { existsSync } from 'node:fs'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

if (!process.env.SEED_PROD) process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
const projectId = process.env.GCLOUD_PROJECT ?? 'demo-piecevite'
initializeApp({ projectId })
const db = getFirestore()

// Couleurs assez foncées pour un texte blanc lisible (WCAG AA). Pas de logos officiels (§7.3).
const brands = [
  { id: 'apple', name: 'iPhone', color: '#3A3A3C' },
  { id: 'samsung', name: 'Samsung', color: '#1F4FA8' },
  { id: 'tecno', name: 'Tecno', color: '#0B6E8A' },
  { id: 'infinix', name: 'Infinix', color: '#2E7D32' },
  { id: 'itel', name: 'Itel', color: '#B3261E' },
  { id: 'xiaomi', name: 'Xiaomi', color: '#C2410C' },
  { id: 'oppo', name: 'Oppo', color: '#047857' },
  { id: 'huawei', name: 'Huawei', color: '#9F1239' },
]

const parts = [
  'screen',
  'battery',
  'charging_port',
  'microphone',
  'speaker',
  'front_camera',
  'back_camera',
  'flex',
  'back_glass',
  'button',
].map((id, order) => ({ id, order }))

const partNames: Record<string, string> = {
  screen: 'Écran',
  battery: 'Batterie',
  charging_port: 'Connecteur de charge',
  microphone: 'Micro',
  speaker: 'Haut-parleur',
  front_camera: 'Caméra avant',
  back_camera: 'Caméra arrière',
  flex: 'Nappe',
  back_glass: 'Vitre arrière',
  button: 'Bouton',
}

// Échantillon : la liste complète (§8) se complète via l'écran admin.
const models: { brandId: string; name: string; releaseYear: number; aliases?: string[] }[] = [
  ...[
    ['iPhone 6', 2014],
    ['iPhone 6s', 2015],
    ['iPhone 7', 2016],
    ['iPhone 7 Plus', 2016],
    ['iPhone 8', 2017],
    ['iPhone 8 Plus', 2017],
    ['iPhone X', 2017],
    ['iPhone XR', 2018],
    ['iPhone XS', 2018],
    ['iPhone XS Max', 2018],
    ['iPhone 11', 2019],
    ['iPhone 11 Pro', 2019],
    ['iPhone 11 Pro Max', 2019],
    ['iPhone 12', 2020],
    ['iPhone 12 Pro', 2020],
    ['iPhone 12 Pro Max', 2020],
    ['iPhone 13', 2021],
    ['iPhone 13 Pro', 2021],
    ['iPhone 13 Pro Max', 2021],
    ['iPhone 14', 2022],
    ['iPhone 14 Pro', 2022],
    ['iPhone 14 Pro Max', 2022],
    ['iPhone 15', 2023],
    ['iPhone 15 Pro', 2023],
    ['iPhone 15 Pro Max', 2023],
    ['iPhone 16', 2024],
    ['iPhone 16 Pro', 2024],
    ['iPhone 16 Pro Max', 2024],
    ['iPhone 17', 2025],
    ['iPhone 17 Pro', 2025],
    ['iPhone 17 Pro Max', 2025],
  ].map(([name, releaseYear]) => ({ brandId: 'apple', name: name as string, releaseYear: releaseYear as number })),
  { brandId: 'samsung', name: 'Galaxy A12', releaseYear: 2020 },
  { brandId: 'samsung', name: 'Galaxy A14', releaseYear: 2023 },
  { brandId: 'samsung', name: 'Galaxy A15', releaseYear: 2023 },
  { brandId: 'samsung', name: 'Galaxy A25', releaseYear: 2023 },
  { brandId: 'samsung', name: 'Galaxy A35', releaseYear: 2024 },
  { brandId: 'samsung', name: 'Galaxy A55', releaseYear: 2024 },
  { brandId: 'samsung', name: 'Galaxy S21', releaseYear: 2021 },
  { brandId: 'samsung', name: 'Galaxy S22', releaseYear: 2022 },
  { brandId: 'samsung', name: 'Galaxy S23', releaseYear: 2023 },
  { brandId: 'samsung', name: 'Galaxy S24', releaseYear: 2024 },
  { brandId: 'samsung', name: 'Galaxy Note 20', releaseYear: 2020 },
  { brandId: 'tecno', name: 'Spark 10', releaseYear: 2023 },
  { brandId: 'tecno', name: 'Spark 20', releaseYear: 2024 },
  { brandId: 'tecno', name: 'Camon 20', releaseYear: 2023 },
  { brandId: 'tecno', name: 'Camon 30', releaseYear: 2024 },
  { brandId: 'tecno', name: 'Pova 5', releaseYear: 2023 },
  { brandId: 'infinix', name: 'Hot 30', releaseYear: 2023 },
  { brandId: 'infinix', name: 'Hot 40', releaseYear: 2024 },
  { brandId: 'infinix', name: 'Note 30', releaseYear: 2023 },
  { brandId: 'infinix', name: 'Smart 8', releaseYear: 2023 },
  { brandId: 'itel', name: 'A70', releaseYear: 2023 },
  { brandId: 'itel', name: 'P55', releaseYear: 2023 },
  { brandId: 'xiaomi', name: 'Redmi 12', releaseYear: 2023 },
  { brandId: 'xiaomi', name: 'Redmi Note 12', releaseYear: 2023 },
  { brandId: 'xiaomi', name: 'Redmi Note 13', releaseYear: 2024 },
  { brandId: 'oppo', name: 'A17', releaseYear: 2022 },
  { brandId: 'oppo', name: 'A58', releaseYear: 2023 },
  { brandId: 'huawei', name: 'Y9 2019', releaseYear: 2018 },
  { brandId: 'huawei', name: 'P30 Lite', releaseYear: 2019 },
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Disposition du bloc caméra, pour dessiner la silhouette (src/components/PhoneSilhouette.tsx). */
function cameraLayout(brandId: string, name: string): string {
  if (brandId !== 'apple') return brandId === 'samsung' ? 'column3' : 'square3'
  if (/Pro/.test(name)) return 'square3'
  if (/^iPhone (6|6s|7|8|XR)$/.test(name)) return 'single'
  if (/Plus|^iPhone X/.test(name)) return 'dual-v'
  return 'square2'
}

// Photos détourées servies depuis public/ : on ne renseigne que celles qui existent (pas de 404 en 3G).
const publicPhoto = (dir: string, id: string): string | null =>
  existsSync(new URL(`../public/${dir}/${id}.webp`, import.meta.url)) ? `/${dir}/${id}.webp` : null

const batch = db.batch()
brands.forEach((b, order) => batch.set(db.doc(`brands/${b.id}`), { name: b.name, color: b.color, order }))
parts.forEach((p) =>
  batch.set(db.doc(`parts/${p.id}`), { name: partNames[p.id], icon: p.id, order: p.order, photo: publicPhoto('parts', p.id) }),
)
for (const m of models) {
  const id = `${m.brandId}-${slug(m.name)}`
  batch.set(db.doc(`models/${id}`), {
    brandId: m.brandId,
    name: m.name,
    aliases: m.aliases ?? [],
    releaseYear: m.releaseYear,
    silhouette: null,
    photo: publicPhoto('phones', id),
    camera: cameraLayout(m.brandId, m.name),
    commonParts: m.brandId === 'apple' ? ['screen', 'battery', 'back_glass', 'charging_port'] : ['screen', 'battery', 'charging_port'],
    requestCount: 0,
  })
}
await batch.commit()
console.log(`Catalogue : ${brands.length} marques, ${parts.length} pièces, ${models.length} modèles.`)
