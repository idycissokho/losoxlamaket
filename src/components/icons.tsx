// Icônes dessinées (SVG en ligne, trait 2.2, couleur héritée).
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

/** Icônes un peu plus petites partout (décision du porteur, déc. 2026 : « c'est trop grand sur le téléphone »). */
const ICON_SCALE = 0.85

function Svg({ size = 28, children, ...rest }: P & { children: React.ReactNode }) {
  const px = Math.round(size * ICON_SCALE)
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconPhone = (p: P) => (
  <Svg {...p}>
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <path d="M10.5 18.5h3" />
  </Svg>
)
export const IconBolt = (p: P) => (
  <Svg {...p}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="none" />
  </Svg>
)
export const IconCamera = (p: P) => (
  <Svg {...p}>
    <path d="M3 8a2 2 0 0 1 2-2h2.5l1.5-2h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.8" />
  </Svg>
)
export const IconBack = (p: P) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)
export const IconSpeaker = (p: P) => (
  <Svg {...p}>
    <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </Svg>
)
export const IconSpeakerOff = (p: P) => (
  <Svg {...p}>
    <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
    <path d="M17 9l5 6M22 9l-5 6" />
  </Svg>
)
export const IconMic = (p: P) => (
  <Svg {...p}>
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5" />
  </Svg>
)
export const IconUser = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Svg>
)
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </Svg>
)
export const IconClose = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)
export const IconBell = (p: P) => (
  <Svg {...p}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
    <path d="M10 21h4" />
  </Svg>
)
export const IconLogout = (p: P) => (
  <Svg {...p}>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h10" />
  </Svg>
)
export const IconShare = (p: P) => (
  <Svg {...p}>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </Svg>
)
export const IconPlusSquare = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </Svg>
)
export const IconBackspace = (p: P) => (
  <Svg {...p}>
    <path d="M8 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H8l-6-7z" />
    <path d="M11 9.5l5 5M16 9.5l-5 5" />
  </Svg>
)
export const IconHourglass = (p: P) => (
  <Svg {...p}>
    <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" />
  </Svg>
)
/** Accueil (barre du bas). */
export const IconHome = (p: P) => (
  <Svg {...p}>
    <path d="M3 11l9-7 9 7" />
    <path d="M5 10v10h5v-6h4v6h5V10" />
  </Svg>
)
/** Historique : horloge avec flèche de retour. */
export const IconHistory = (p: P) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5M12 7v5l3 2" />
  </Svg>
)
export const IconGallery = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-9 9" />
  </Svg>
)

/** Ajouter à l'écran d'accueil : téléphone + flèche. */
export const IconInstall = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="2" width="11" height="20" rx="2.2" />
    <path d="M10.5 7v7M7.8 11.5l2.7 2.7 2.7-2.7" />
    <path d="M18.5 9v6M21.5 12h-6" />
  </Svg>
)

/** Réparateur : tournevis + téléphone. */
export const IconRepairer = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="3" width="10" height="17" rx="2" />
    <path d="M7 16.5h2" />
    <path d="M15 21l5-5M18.5 11.5l2 2-3.5 3.5-2-2zM17 13l-3-3" />
  </Svg>
)
/** Boutiquier : échoppe à auvent. */
export const IconSeller = (p: P) => (
  <Svg {...p}>
    <path d="M3 9l2-5h14l2 5M3 9h18M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3" />
    <path d="M5 12v9h14v-9M10 21v-5h4v5" />
  </Svg>
)
/** Coursier : personne qui court avec un colis. */
export const IconCourier = (p: P) => (
  <Svg {...p}>
    <circle cx="13.5" cy="4" r="2" />
    <path d="M9 21l2.5-6 3 2.5V22M8 11l3-3.5 3.5 2 2 3h3M11.5 7.5 10 13" />
    <rect x="2.5" y="12" width="5" height="4.5" rx=".8" />
  </Svg>
)
/** Place numérotée : pastille avec repère. */
export const IconPlace = (p: P) => (
  <Svg {...p}>
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Svg>
)

/** Lecture d'un enregistrement (note vocale, nom) : remplace le haut-parleur (décision du porteur, déc. 2026). */
export const IconPlay = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" />
  </Svg>
)

export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
  </Svg>
)

export const IconDots = (p: P) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="1.6" fill="currentColor" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <circle cx="19" cy="12" r="1.6" fill="currentColor" />
  </Svg>
)

export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />
  </Svg>
)
/** Réglages : roue dentée. */
export const IconGear = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
  </Svg>
)
/** Paiement à la livraison : billet. */
export const IconCash = (p: P) => (
  <Svg {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M6 9.5v5M18 9.5v5" />
  </Svg>
)
/** Paiement mobile (Wave, Orange Money) : téléphone + ondes. */
export const IconMobilePay = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="3" width="10" height="18" rx="2" />
    <path d="M8 17.5h2" />
    <path d="M17 9.5a3.5 3.5 0 0 1 0 5M19.5 7.5a6.5 6.5 0 0 1 0 9" />
  </Svg>
)
/** Flèche « ouvrir » (›). */
export const IconChevron = (p: P) => (
  <Svg {...p}>
    <path d="m9 5 7 7-7 7" />
  </Svg>
)
/** Cadenas : code secret. */
export const IconLock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    <circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none" />
  </Svg>
)
