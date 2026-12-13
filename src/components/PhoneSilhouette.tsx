// Silhouette de téléphone vu de dos, avec la disposition du bloc caméra (indice visuel n° 1).
export type CameraLayout = 'single' | 'dual-v' | 'square2' | 'square3' | 'column3'

interface Props {
  camera?: string | null
  size?: number
  className?: string
}

const LENS = { fill: 'var(--ink)', stroke: 'var(--gold-light)', strokeWidth: 1 }

export function PhoneSilhouette({ camera, size = 120, className }: Props) {
  const layout = (camera ?? 'square3') as CameraLayout
  return (
    <svg className={className} width={size * 0.55} height={size} viewBox="0 0 55 100" aria-hidden="true">
      <rect x="2" y="2" width="51" height="96" rx="9" fill="var(--white)" stroke="var(--gold)" strokeWidth="3" />
      {layout === 'single' && <circle cx="13" cy="13" r="4.5" {...LENS} />}
      {layout === 'dual-v' && (
        <>
          <rect x="7" y="6" width="12" height="22" rx="6" fill="var(--gold-soft)" stroke="var(--gold-deep)" strokeWidth="1.2" />
          <circle cx="13" cy="12" r="4" {...LENS} />
          <circle cx="13" cy="22" r="4" {...LENS} />
        </>
      )}
      {(layout === 'square2' || layout === 'square3') && (
        <>
          <rect x="6" y="6" width="22" height="22" rx="6" fill="var(--gold-soft)" stroke="var(--gold-deep)" strokeWidth="1.2" />
          <circle cx="13" cy="13" r="4.3" {...LENS} />
          <circle cx={layout === 'square2' ? 21 : 13} cy={layout === 'square2' ? 21 : 22} r="4.3" {...LENS} />
          {layout === 'square3' && <circle cx="22" cy="17.5" r="4.3" {...LENS} />}
        </>
      )}
      {layout === 'column3' && (
        <>
          <circle cx="12" cy="11" r="4" {...LENS} />
          <circle cx="12" cy="21" r="4" {...LENS} />
          <circle cx="12" cy="31" r="4" {...LENS} />
        </>
      )}
    </svg>
  )
}
