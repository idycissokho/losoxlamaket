// Photo d'une pièce (WebP détouré, §7.1 bis). Sans photo, ou si elle ne charge pas : icône dessinée.
import { useState } from 'react'
import { PartIcon } from './PartIcon'

interface Props {
  partId: string
  photo?: string | null
  /** Côté du carré en px. */
  size: number
  className?: string
}

export function PartPhoto({ partId, photo, size, className }: Props) {
  const [failed, setFailed] = useState(false)
  const cls = `part-photo${className ? ` ${className}` : ''}`
  return (
    <span className={cls} style={{ width: size, height: size }}>
      {photo && !failed ? (
        <img
          src={photo}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <PartIcon part={partId} size={Math.round(size * 0.72)} />
      )}
    </span>
  )
}
