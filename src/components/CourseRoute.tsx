// Trajet de la pièce, compréhensible sans lire : boutique (place) ── coursier qui roule ──▶ atelier (place).
// Étape « aller chercher » : la boutique est la cible (anneau bleu qui pulse), le coursier attend au départ.
// Étape « apporter » : boutique cochée verte, le coursier roule avec la pièce vers l'atelier, qui devient la cible.
// Animations : transform + opacity uniquement, coupées en mouvement réduit (§7.3 bis).
import { PartIcon } from './PartIcon'
import { IconCheck, IconCourier, IconPlace, IconRepairer, IconSeller, IconUser } from './icons'

export interface RouteStop {
  name?: string
  photoUrl?: string | null
  place: string
}

interface Props {
  from: RouteStop
  to: RouteStop
  /** pickup : aller chercher la pièce à la boutique ; dropoff : l'apporter à l'atelier ; done : livrée. */
  leg: 'pickup' | 'dropoff' | 'done'
  partId: string
  /** Qui roule : un coursier, ou le boutiquier qui livre lui-même. */
  traveler?: 'courier' | 'seller'
}

export function CourseRoute({ from, to, leg, partId, traveler = 'courier' }: Props) {
  const Traveler = traveler === 'seller' ? IconSeller : IconCourier
  return (
    <div className={`course-route is-${leg}`} role="img" aria-label={`Place ${from.place} → Place ${to.place}`}>
      <Stop stop={from} Icon={IconSeller} state={leg === 'pickup' ? 'target' : 'done'} />
      <div className="cr-track" aria-hidden="true">
        <span className="cr-lane">
          <span className="cr-traveler">
            <Traveler size={30} />
            {leg !== 'pickup' && (
              <span className="cr-part">
                <PartIcon part={partId} size={20} />
              </span>
            )}
          </span>
        </span>
      </div>
      <Stop stop={to} Icon={IconRepairer} state={leg === 'dropoff' ? 'target' : leg === 'done' ? 'done' : 'next'} />
    </div>
  )
}

function Stop({ stop, Icon, state }: { stop: RouteStop; Icon: typeof IconUser; state: 'target' | 'done' | 'next' }) {
  return (
    <div className={`cr-stop is-${state}`}>
      <span className="cr-badge">
        {stop.photoUrl ? <img src={stop.photoUrl} alt="" /> : <Icon size={32} />}
        {(state === 'done' || stop.photoUrl) && (
          <span className="cr-corner">{state === 'done' ? <IconCheck size={16} /> : <Icon size={16} />}</span>
        )}
      </span>
      <span className="cr-place">
        <IconPlace size={22} />
        {stop.place}
      </span>
      {stop.name && <span className="cr-name">{stop.name}</span>}
    </div>
  )
}
