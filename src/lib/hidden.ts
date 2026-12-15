// « Supprimer » une ligne (menu ⋯) : chacun masque une demande ou une course de SES écrans, sans rien
// effacer chez les autres (décision du porteur, déc. 2026). Stocké dans users/{uid}/hidden/{id} :
// le choix suit l'utilisateur sur un autre téléphone. Une seule écoute par session.
import { useSyncExternalStore } from 'react'
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from './firebase'

let currentUid: string | null = null
let ids: Set<string> = new Set()
let stop: (() => void) | null = null
const listeners = new Set<() => void>()

function start(uid: string) {
  if (currentUid === uid) return
  stop?.()
  currentUid = uid
  ids = new Set()
  stop = onSnapshot(
    collection(db, 'users', uid, 'hidden'),
    (snap) => {
      ids = new Set(snap.docs.map((d) => d.id))
      listeners.forEach((l) => l())
    },
    (err) => console.error('[hidden]', err),
  )
}

const empty: Set<string> = new Set()

/** Ids masqués par l'utilisateur connecté (vide sans compte). */
export function useHidden(uid: string | undefined): Set<string> {
  return useSyncExternalStore(
    (l) => {
      if (uid) start(uid)
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => (uid && currentUid === uid ? ids : empty),
  )
}

/** Retire / remet une ligne à l'écran tout de suite, avant la réponse du serveur (réseau faible). */
export function setHiddenLocal(uid: string, id: string, hidden: boolean) {
  if (currentUid !== uid) return
  const next = new Set(ids)
  if (hidden) next.add(id)
  else next.delete(id)
  ids = next
  listeners.forEach((l) => l())
}

export async function hideItem(uid: string, id: string, kind: 'request' | 'course'): Promise<void> {
  setHiddenLocal(uid, id, true)
  try {
    await setDoc(doc(db, 'users', uid, 'hidden', id), { kind, at: serverTimestamp() })
  } catch (e) {
    setHiddenLocal(uid, id, false)
    throw e
  }
}
