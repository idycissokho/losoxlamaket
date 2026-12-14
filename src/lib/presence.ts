// « En ligne / Hors ligne » : présence choisie par l'utilisateur + état du réseau du téléphone.
import { useSyncExternalStore } from 'react'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from './firebase'
import type { UserProfile } from './types'

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** Le téléphone a-t-il du réseau ? */
export function useNetwork(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

/** Qui peut se mettre hors ligne : le boutiquier (alertes) et le coursier validé (= « Disponible »). */
export function canToggle(profile: UserProfile): boolean {
  return profile.role === 'seller' || (profile.role === 'courier' && profile.courier?.status === 'active')
}

/** Présence choisie (sans le réseau). Coursier : « Disponible ». Autres : en ligne sauf `online: false`. */
export function isOnline(profile: UserProfile): boolean {
  if (profile.role === 'courier') return profile.courier?.available === true
  return profile.online !== false
}

export function setOnline(uid: string, profile: UserProfile, value: boolean) {
  const field = profile.role === 'courier' ? 'courier.available' : 'online'
  return updateDoc(doc(db, 'users', uid), { [field]: value })
}
