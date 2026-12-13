// Catalogue lu depuis Firestore (jamais en dur : CLAUDE.md §8). Seed : scripts/seed-catalog.ts
import { useEffect, useState } from 'react'
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from './firebase'
import type { Brand } from '../components/BrandBadge'

export function useBrands(): { brands: Brand[]; loading: boolean } {
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'brands'), orderBy('order')),
        (snap) => {
          setBrands(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Brand, 'id'>) })))
          setLoading(false)
        },
        (err) => {
          console.error('[catalog] marques', err)
          setLoading(false)
        },
      ),
    [],
  )
  return { brands, loading }
}
