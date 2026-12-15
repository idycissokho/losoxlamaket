// Notifications push FCM (CLAUDE.md §10.4) : Android OK ; iPhone seulement si l'appli est installée.
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { app, db } from './firebase'
import { callable } from './api'

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY

/** Ce téléphone reçoit les push du serveur : les notifications locales (notify.ts) deviennent inutiles. */
export const PUSH_FLAG = 'pv.push'

export type PushState = 'unsupported' | 'default' | 'granted' | 'denied'

export async function pushState(): Promise<PushState> {
  if (!VAPID_KEY || !('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported())) return 'unsupported'
  return Notification.permission as PushState
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // En développement le service worker n'est pas enregistré automatiquement (voir install.ts).
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.register('/sw.js')
}

/** À appeler sur un toucher : demande la permission, enregistre le jeton de l'appareil. */
export async function enablePush(uid: string): Promise<PushState> {
  const state = await pushState()
  if (state === 'unsupported' || state === 'denied') return state
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission as PushState
  await saveToken(uid)
  return 'granted'
}

/** Au démarrage : rafraîchit le jeton si la permission est déjà donnée. */
export async function refreshPushToken(uid: string): Promise<void> {
  if ((await pushState()) === 'granted') await saveToken(uid).catch((e) => console.warn('[push] jeton', e))
}

async function saveToken(uid: string) {
  const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: await registration() })
  if (!token) return
  localStorage.setItem(PUSH_FLAG, '1')
  await setDoc(doc(db, 'users', uid, 'tokens', token), { createdAt: serverTimestamp(), platform: navigator.userAgent.slice(0, 120) })
}

/** À la déconnexion : l'appareil ne doit plus recevoir les alertes de ce compte. */
export async function disablePush(): Promise<void> {
  localStorage.removeItem(PUSH_FLAG)
  if ((await pushState()) === 'granted') await deleteToken(getMessaging(app)).catch(() => {})
}

/** Le serveur envoie une notification de test à ce téléphone : preuve que les alertes arriveront appli fermée. */
const pushTestFn = callable<Record<string, never>, { sent: number }>('pushTest')
export async function sendPushTest(): Promise<number> {
  try {
    return (await pushTestFn({})).sent
  } catch (e) {
    console.warn('[push] test', e)
    return 0
  }
}
