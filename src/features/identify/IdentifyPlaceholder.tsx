// Identification par photo : phase 2 (Cloud Function identifyPhone).
import { Link } from 'react-router'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { Header } from '../../components/Header'
import { IconCamera, IconHourglass } from '../../components/icons'

export function IdentifyPlaceholder() {
  return (
    <>
      <Header back profile={false} />
      <main className="screen screen-center">
        <IconCamera size={72} className="gold-text" />
        <IconHourglass size={40} style={{ color: 'var(--wait)' }} />
        <h1 className="title">Bientôt</h1>
        <AudioHint segments={[p('bientot')]} />
        <Link to="/" className="btn">
          OK
        </Link>
      </main>
    </>
  )
}
