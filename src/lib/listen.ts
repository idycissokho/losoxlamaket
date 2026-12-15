// Écoute Firestore qui se relance après une erreur.
// Un onSnapshot refusé meurt définitivement : juste après l'inscription, le profil n'est pas encore
// écrit côté serveur, les règles refusent, et le boutiquier ne recevrait plus aucune demande.
import { onSnapshot, type DocumentData, type Query, type QuerySnapshot } from 'firebase/firestore'

export function listenWithRetry<T = DocumentData>(q: Query<T>, onNext: (snap: QuerySnapshot<T>) => void, label: string): () => void {
  let stopped = false
  let unsub: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  const start = () => {
    unsub = onSnapshot(
      q,
      (snap) => {
        attempt = 0
        onNext(snap)
      },
      (err) => {
        // Juste après l'inscription, le refus est attendu (profil pas encore arrivé au serveur) : simple note.
        if (err.code === 'permission-denied' && attempt < 3) console.info(label, 'refus temporaire, nouvel essai')
        else console.error(label, err)
        if (stopped) return
        // 1 s, 2 s, 4 s… jusqu'à 15 s entre deux essais.
        timer = setTimeout(start, Math.min(1000 * 2 ** attempt++, 15_000))
      },
    )
  }
  start()
  return () => {
    stopped = true
    clearTimeout(timer)
    unsub?.()
  }
}
