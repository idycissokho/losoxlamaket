// Catalogue (CLAUDE.md §8) : l'admin enrichit marques et modèles sans toucher au code.
import { useState } from 'react'
import { motion } from 'motion/react'
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useBrands, useModels } from '../../lib/catalog'
import { playSound } from '../../lib/sounds'
import { BrandBadge } from '../../components/BrandBadge'
import { Header } from '../../components/Header'
import { PhoneSilhouette, type CameraLayout } from '../../components/PhoneSilhouette'
import { IconCheck, IconPhone } from '../../components/icons'
import './admin.css'

const LAYOUTS: CameraLayout[] = ['single', 'dual-v', 'square2', 'square3', 'column3']
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function CatalogAdmin() {
  const { brands } = useBrands()
  const [brandId, setBrandId] = useState<string | null>(null)
  const brand = brands.find((b) => b.id === brandId) ?? null
  return (
    <>
      <Header back="/admin" />
      <main className="screen">
        <div className="step-head">
          <IconPhone size={32} className="gold-text" />
          <h1 className="title">Catalogue</h1>
        </div>
        <div className="brand-grid">
          {brands.map((b) => (
            <BrandBadge key={b.id} brand={b} size={72} selected={b.id === brandId} onClick={() => setBrandId(b.id)} />
          ))}
        </div>
        <NewBrand order={brands.length} />
        {brand && <ModelsEditor key={brand.id} brandId={brand.id} brandName={brand.name} />}
      </main>
    </>
  )
}

function NewBrand({ order }: { order: number }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#1F4FA8')
  const add = async () => {
    const id = slug(name)
    if (!id) return
    await setDoc(doc(db, 'brands', id), { name: name.trim(), color, order })
    setName('')
    void playSound('success')
  }
  return (
    <div className="card catalog-form">
      <input
        className="field"
        placeholder="Nouvelle marque"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={20}
        aria-label="Nom de la marque"
      />
      <input type="color" className="color-input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur" />
      <button type="button" className="btn btn-primary" onClick={add} disabled={!slug(name)} aria-label="Ajouter la marque">
        +
      </button>
    </div>
  )
}

function ModelsEditor({ brandId, brandName }: { brandId: string; brandName: string }) {
  const { models } = useModels(brandId)
  const [name, setName] = useState('')
  const [year, setYear] = useState(() => String(new Date().getFullYear()))
  const [camera, setCamera] = useState<CameraLayout>('square3')
  const add = async () => {
    const n = name.trim()
    if (!n) return
    await setDoc(doc(db, 'models', `${brandId}-${slug(n)}`), {
      brandId,
      name: n,
      aliases: [],
      releaseYear: Number(year) || null,
      silhouette: null,
      camera,
      commonParts: ['screen', 'battery', 'charging_port'],
      requestCount: 0,
      createdAt: serverTimestamp(),
    })
    setName('')
    void playSound('success')
  }
  return (
    <section className="card">
      <h2 className="section-title">{brandName}</h2>
      <div className="catalog-form">
        <input
          className="field"
          placeholder="Modèle"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          aria-label="Nom du modèle"
        />
        <input
          className="field year-field"
          inputMode="numeric"
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
          aria-label="Année"
        />
      </div>
      <div className="layout-pick" role="radiogroup" aria-label="Caméras">
        {LAYOUTS.map((l) => (
          <motion.button
            key={l}
            type="button"
            role="radio"
            aria-checked={camera === l}
            aria-label={l}
            className={`layout-tile${camera === l ? ' is-selected' : ''}`}
            whileTap={{ scale: 0.92 }}
            onClick={() => setCamera(l)}
          >
            <PhoneSilhouette camera={l} size={56} />
          </motion.button>
        ))}
      </div>
      <button type="button" className="btn btn-primary btn-wide" onClick={add} disabled={!name.trim()}>
        <IconCheck size={24} /> Ajouter
      </button>
      <ul className="model-list">
        {models.map((m) => (
          <li key={m.id}>
            <PhoneSilhouette camera={m.camera} size={40} />
            <span className="model-name">{m.name}</span>
            <span className="label">{m.releaseYear}</span>
            <span className="label">🔥 {m.requestCount}</span>
            <select
              className="layout-select"
              value={m.camera ?? 'square3'}
              aria-label={`Caméras ${m.name}`}
              onChange={(e) => void updateDoc(doc(db, 'models', m.id), { camera: e.target.value })}
            >
              {LAYOUTS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </section>
  )
}
