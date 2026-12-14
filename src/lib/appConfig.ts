// Réglages de l'appli modifiables par l'admin (config/app).
import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase'

/** Coursiers actifs dès l'inscription (vrai par défaut). Mettre config/app.autoApproveCouriers à false
 *  pour revenir à la validation par l'administrateur (CLAUDE.md §5.1). */
export async function autoApproveCouriers(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'))
    return snap.get('autoApproveCouriers') !== false
  } catch {
    return false
  }
}

/** Frais de course (config/app.courseFee, 500 F par défaut), lus une fois par session. */
let feeCache: Promise<number> | null = null
export function courseFee(): Promise<number> {
  feeCache ??= getDoc(doc(db, 'config', 'app'))
    .then((snap) => Number(snap.get('courseFee') ?? 500))
    .catch(() => 500)
  return feeCache
}

export function useCourseFee(): number {
  const [fee, setFee] = useState(500)
  useEffect(() => {
    let live = true
    void courseFee().then((f) => live && setFee(f))
    return () => {
      live = false
    }
  }, [])
  return fee
}
