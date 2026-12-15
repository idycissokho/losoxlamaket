// Accueil sans compte : identification par photo (fonction phare) + commencer.
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { p } from '../../lib/phrases'
import { AudioHint } from '../../components/AudioHint'
import { InstallButton } from '../../components/InstallButton'
import { Logo } from '../../components/Logo'
import { IconCamera, IconPhone } from '../../components/icons'
import { cascade, listItem } from '../../motion/variants'

export function Welcome() {
  return (
    <motion.main className="screen screen-center welcome" variants={cascade} initial="initial" animate="animate">
      <motion.div variants={listItem}>
        <Logo size={84} withName />
      </motion.div>
      <motion.div variants={listItem} className="welcome-audio">
        <AudioHint segments={[p('bienvenue'), p('identifier')]} />
      </motion.div>
      <motion.div variants={listItem}>
        <Link to="/identifier" className="camera-hero" aria-label="Identifier un téléphone par photo">
          <span className="halo" />
          <IconCamera size={64} />
          <span>Photo</span>
        </Link>
      </motion.div>
      <motion.div variants={listItem} className="welcome-actions">
        <Link to="/connexion" className="btn btn-primary btn-wide">
          <IconPhone size={26} /> Commencer
        </Link>
        <InstallButton />
      </motion.div>
      {/* Accès admin camouflé en numéro de version (décision du porteur, déc. 2026). */}
      <Link to="/admin" className="welcome-version">
        v1.0
      </Link>
    </motion.main>
  )
}
