// Administration : phase 8 (validation coursiers, catalogue, voix, indicateurs).
import { Header } from '../../components/Header'
import { IconHourglass } from '../../components/icons'

export function AdminHome() {
  return (
    <>
      <Header />
      <main className="screen screen-center">
        <IconHourglass size={56} style={{ color: 'var(--wait)' }} />
        <h1 className="title">Admin</h1>
      </main>
    </>
  )
}
