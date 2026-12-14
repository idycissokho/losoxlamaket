// Bouton « Historique » : ventes (boutiquier) ou courses (coursier), chaque ligne ouvre le détail.
import { Link } from 'react-router'
import { p } from '../lib/phrases'
import { AudioHint } from './AudioHint'
import { IconHistory } from './icons'

export function HistoryLink() {
  return (
    <div className="history-link-row">
      <Link to="/historique" className="btn btn-wide history-link">
        <IconHistory size={28} /> Historique
      </Link>
      <AudioHint segments={[p('historique')]} auto={false} />
    </div>
  )
}
