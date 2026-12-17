// Noms des pièces. Le catalogue (Firestore `parts`, modifiable dans le tableau de bord) a le dernier mot ;
// les légendes courtes ci-dessous servent tant qu'il n'est pas chargé (ou hors ligne).
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'

export const PART_LABELS: Record<string, string> = {
  screen: 'Écran',
  battery: 'Batterie',
  charging_port: 'Charge',
  microphone: 'Micro',
  speaker: 'Haut-parleur',
  front_camera: 'Caméra avant',
  back_camera: 'Caméra arrière',
  flex: 'Nappe',
  back_glass: 'Vitre arrière',
  button: 'Bouton',
}

// Nom long donné au départ par le seed : on garde la légende courte tant que l'admin ne l'a pas changé.
const SEED_LONG: Record<string, string> = { charging_port: 'Connecteur de charge' }

const names = new Map<string, string>()
const hidden = new Set<string>()

/** Pièce retirée par l'admin : plus proposée (son nom reste pour les anciennes demandes). */
export const isPartHidden = (id: string) => hidden.has(id)

/** Nom d'une pièce pour l'affichage : catalogue, sinon légende par défaut, sinon son identifiant.
 *  `custom` : nom tapé pour une « Autre pièce » (hors catalogue). */
export function partLabel(id: string | null | undefined, custom?: string | null): string {
  if (custom?.trim()) return custom.trim()
  if (!id || id === 'other') return id === 'other' ? 'Autre pièce' : 'Pièce'
  const n = names.get(id)
  if (n && n !== SEED_LONG[id]) return n
  return PART_LABELS[id] || n || id
}

let started = false
/** Écoute les noms du catalogue (une fois, au démarrage de l'appli : une dizaine de petits documents). */
export function watchPartNames(): void {
  if (started) return
  started = true
  onSnapshot(
    collection(db, 'parts'),
    (snap) => {
      names.clear()
      hidden.clear()
      for (const d of snap.docs) {
        if (d.get('hidden') === true) hidden.add(d.id)
        const n = d.get('name')
        if (typeof n === 'string' && n.trim()) names.set(d.id, n.trim())
      }
    },
    (err) => {
      started = false
      console.info('[parts] noms', err.code)
    },
  )
}
