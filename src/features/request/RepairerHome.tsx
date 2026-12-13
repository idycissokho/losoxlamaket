// Accueil réparateur : l'arène. Au centre « Demander », autour les marques (lues dans Firestore).
// Le parcours guidé complet (Marque → Modèle → Pièce → Photo → Envoyer) arrive en phase 3.
import { useState } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { announce } from '../../lib/audio'
import { p } from '../../lib/phrases'
import { useBrands } from '../../lib/catalog'
import { Header } from '../../components/Header'
import { AudioHint } from '../../components/AudioHint'
import { BrandBadge } from '../../components/BrandBadge'
import { Circle } from '../../components/Circle'
import { IconBolt, IconCamera, IconPhone } from '../../components/icons'
import { spring } from '../../motion/variants'

export function RepairerHome() {
  const { brands } = useBrands()
  const [brandId, setBrandId] = useState<string | null>(null)
  return (
    <>
      <Header />
      <main className="screen">
        <div className="step-head">
          <h1 className="title">Demander</h1>
          <AudioHint segments={[p('demander')]} />
        </div>
        <Circle
          progress={brandId ? 0.2 : 0}
          center={
            <motion.button
              type="button"
              className="center-btn"
              whileTap={{ scale: 0.94 }}
              transition={spring}
              onClick={() => announce([p('bientot')])}
            >
              <span className="halo" />
              <span className="center-icon">
                <IconPhone size={40} />
                <IconBolt size={22} className="center-bolt" />
              </span>
              Demander
            </motion.button>
          }
          items={brands.slice(0, 10).map((b) => ({
            id: b.id,
            node: <BrandBadge brand={b} size={64} selected={brandId === b.id} onClick={() => setBrandId(b.id === brandId ? null : b.id)} />,
          }))}
        />
        <Link to="/identifier" className="btn btn-wide">
          <IconCamera size={28} className="gold-text" /> Photo
        </Link>
      </main>
    </>
  )
}
