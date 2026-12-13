// Réglages de l'appli modifiables par l'admin (config/app).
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
