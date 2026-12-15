// Initialisation Firebase. En développement : émulateurs (jamais la prod).
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache } from 'firebase/firestore'

const env = import.meta.env
const projectId = env.VITE_FIREBASE_PROJECT_ID || 'demo-piecevite'

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'demo-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(app)
auth.languageCode = 'fr'

// Cache local : l'appli reste utilisable quand le réseau du marché faiblit.
export const db = initializeFirestore(app, { localCache: persistentLocalCache() })

export const USE_EMULATORS = env.DEV && env.VITE_USE_EMULATORS !== 'false'

if (USE_EMULATORS) {
  const host = location.hostname
  // Ports changeables (tests sur un émulateur à part) ; par défaut ceux de firebase.json.
  connectAuthEmulator(auth, `http://${host}:${env.VITE_AUTH_EMULATOR_PORT || 9099}`, { disableWarnings: true })
  connectFirestoreEmulator(db, host, Number(env.VITE_FIRESTORE_EMULATOR_PORT || 8080))
}
