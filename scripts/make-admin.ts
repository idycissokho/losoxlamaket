// Donne le rôle admin à un utilisateur déjà inscrit (au départ : le porteur du projet, §3).
// Usage : node scripts/make-admin.ts +221771234567          (émulateur)
//         SEED_PROD=1 GOOGLE_APPLICATION_CREDENTIALS=… node scripts/make-admin.ts +221…   (prod)
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const phone = process.argv[2]
if (!phone || !/^\+\d{8,15}$/.test(phone)) {
  console.error('Usage : node scripts/make-admin.ts +221XXXXXXXXX')
  process.exit(1)
}
if (!process.env.SEED_PROD) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
}
initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? (process.env.SEED_PROD ? 'losoxlamaket' : 'demo-piecevite') })
const user = await getAuth().getUserByPhoneNumber(phone)
await getFirestore().doc(`users/${user.uid}`).set({ role: 'admin' }, { merge: true })
console.log(`${phone} (${user.uid}) est administrateur.`)
