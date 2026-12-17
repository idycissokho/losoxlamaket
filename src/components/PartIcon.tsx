// Icônes dessinées des pièces (CLAUDE.md §6.1). Le texte n'est qu'une légende secondaire.
import type { ReactNode } from 'react'

const PATHS: Record<string, ReactNode> = {
  screen: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M8.5 5h7v12h-7z" fill="var(--gold-light)" />
      <path d="M10 7l3 3-2 2 3 3" stroke="var(--no)" />
    </>
  ),
  battery: (
    <>
      <rect x="7" y="4" width="10" height="17" rx="2" />
      <path d="M10 2.5h4" />
      <path d="M12.5 8 10 13h4l-2.5 5" />
    </>
  ),
  charging_port: (
    <>
      <rect x="5" y="9" width="14" height="6" rx="3" />
      <path d="M8.5 12h7" />
      <path d="M12 15v6M9.5 21h5" />
    </>
  ),
  microphone: (
    <>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  front_camera: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <circle cx="12" cy="5.5" r="1.4" fill="currentColor" />
      <path d="M9 13a3 3 0 0 1 6 0" />
    </>
  ),
  back_camera: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <rect x="8" y="4" width="6" height="6" rx="1.8" />
      <circle cx="11" cy="7" r="1.3" fill="currentColor" />
    </>
  ),
  flex: (
    <>
      <path d="M4 6h8a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h12" />
      <rect x="16" y="15" width="5" height="6" rx="1" />
    </>
  ),
  back_glass: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" fill="var(--gold-light)" />
      <path d="M8 18 16 6M11 20l6-9" stroke="var(--white)" />
    </>
  ),
  other: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6" />
      <path d="M12 16.6h.01" />
    </>
  ),
  button: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M18 7.5h2.5v5H18" fill="currentColor" />
    </>
  ),
}

export function PartIcon({ part, size = 36 }: { part: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[part] ?? PATHS.screen}
    </svg>
  )
}
