// Bouton haut-parleur : rejoue la consigne wolof de l'écran.
// À l'arrivée sur l'écran, la consigne s'affiche en bas (texte wolof) sans parler ;
// elle est lue quand on touche un haut-parleur.
import { useEffect } from 'react'
import { announce, type Segment } from '../lib/audio'

export function AudioHint({ segments, auto = true }: { segments: Segment[]; auto?: boolean }) {
  const sig = JSON.stringify(segments)
  useEffect(() => {
    if (auto) void announce(JSON.parse(sig), { silent: true })
  }, [sig, auto])
  // Bouton haut-parleur retiré de toute l'appli (décision du porteur, déc. 2026) : rien n'est affiché.
  // Le composant reste en place pour le remettre quand les vraies voix wolof seront enregistrées.
  return null
}
