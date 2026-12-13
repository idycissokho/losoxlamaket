// Tableau de bord boutiquier (temps réel : phase 4).
import { useSession } from '../../app/session'
import { p } from '../../lib/phrases'
import { useBrands } from '../../lib/catalog'
import { Header } from '../../components/Header'
import { AlarmGate } from '../../components/AlarmGate'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { IconHourglass, IconSeller } from '../../components/icons'

export function SellerHome() {
  const { profile } = useSession()
  const { brands } = useBrands()
  const mine = brands.filter((b) => profile?.brands?.includes(b.id))
  return (
    <>
      <Header />
      <main className="screen">
        <div className="step-head">
          <IconSeller size={36} className="gold-text" />
          <h1 className="title">Place {profile?.place}</h1>
        </div>
        <AlarmGate />
        <div className="brand-row">
          {mine.map((b) => (
            <BrandBadge key={b.id} brand={b} size={52} />
          ))}
        </div>
        <div className="card empty-state">
          <IconHourglass size={44} style={{ color: 'var(--wait)' }} />
          <span className="label">Demandes : bientôt</span>
          <AudioHint segments={[p('bientot')]} auto={false} />
        </div>
      </main>
    </>
  )
}
