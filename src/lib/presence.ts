// « En ligne / Hors ligne » : présence choisie par l'utilisateur + état du réseau du téléphone.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { collection, doc, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { auth, db } from './firebase'
import { listenWithRetry } from './listen'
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

/** Qui peut se mettre hors ligne : le boutiquier et le réparateur (alertes) et le coursier validé (= « Disponible »). */
export function canToggle(profile: UserProfile): boolean {
  // Réparateur : « Hors ligne » = plus de demandes de ses collègues (décision du porteur, déc. 2026).
  return profile.role === 'seller' || profile.role === 'repairer' || (profile.role === 'courier' && profile.courier?.status === 'active')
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

// ── Présence réelle : appli ouverte ──────────────────────────────────
/** Même fenêtre que le serveur (backend/app/logic/rules.py PRESENCE_WINDOW_SECONDS). */
export const PRESENCE_WINDOW_MS = 240_000
const HEARTBEAT_MS = 90_000

/** Tant que l'appli est visible, écrit users.lastSeen toutes les 90 s (et au retour sur l'appli). */
export function usePresenceHeartbeat(uid: string | undefined) {
  useEffect(() => {
    if (!uid) return
    const beat = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      updateDoc(doc(db, 'users', uid), { lastSeen: serverTimestamp() }).catch((e) => console.warn('[presence]', e))
    }
    beat()
    const t = setInterval(beat, HEARTBEAT_MS)
    document.addEventListener('visibilitychange', beat)
    window.addEventListener('online', beat)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', beat)
      window.removeEventListener('online', beat)
    }
  }, [uid])
}

/** Présent = « En ligne » choisi + appli ouverte il y a moins de 4 min. */
export function isPresent(u: Pick<UserProfile, 'online' | 'lastSeen'>, now: number): boolean {
  if (u.online === false) return false
  const seen = u.lastSeen?.toMillis?.()
  return seen !== undefined && now - seen <= PRESENCE_WINDOW_MS
}

type Presence = Pick<UserProfile, 'online' | 'lastSeen' | 'courier'>

/**
 * En temps réel : combien de boutiquiers en ligne pour une marque (« other » : tous),
 * ou de coursiers validés, « Disponible » et l'appli ouverte. null tant que ce n'est pas chargé.
 */
export function useOnlineCount(role: 'seller' | 'courier' | 'repairer', brandId?: string | null): number | null {
  const key = role === 'courier' ? 'courier' : role === 'repairer' ? 'repairer' : brandId ? `seller:${brandId}` : ''
  const [state, setState] = useState<{ key: string; people: Presence[] } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!key) return
    const users = collection(db, 'users')
    const q =
      key === 'courier'
        ? query(users, where('role', '==', 'courier'), where('courier.available', '==', true))
        : key === 'repairer'
          ? query(users, where('role', '==', 'repairer'))
          : key === 'seller:other'
            ? query(users, where('role', '==', 'seller'))
            : query(users, where('role', '==', 'seller'), where('brands', 'array-contains', brandId))
    // Les réparateurs : sans soi-même (on ne se demande pas une pièce).
    const me = auth.currentUser?.uid
    return listenWithRetry(
      q,
      (snap) => setState({ key, people: snap.docs.filter((d) => d.id !== me).map((d) => d.data() as Presence) }),
      `[presence] ${key}`,
    )
  }, [key, brandId])
  // Le compte baisse tout seul quand quelqu'un ferme l'appli : on recompte toutes les 30 s.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  if (!state || state.key !== key) return null
  return state.people.filter((u) => isPresent(u, now) && (role !== 'courier' || u.courier?.status === 'active')).length
}
