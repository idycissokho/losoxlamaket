// Photo du dos d'un modèle (WebP détouré, §7 refonte). Sans photo, ou si elle ne charge pas :
// silhouette SVG avec le bloc caméra, pour que l'écran reste lisible sans texte.
import { useState } from 'react'
import { PhoneSilhouette } from './PhoneSilhouette'

interface Props {
  photo?: string | null
  camera?: string | null
  /** Hauteur en px ; la largeur suit (rapport 1:2 d'un téléphone). */
  size: number
  className?: string
  /** Les photos visibles d'emblée se chargent tout de suite, les autres à l'approche. */
  eager?: boolean
}

export function ModelPhoto({ photo, camera, size, className, eager }: Props) {
  const [failed, setFailed] = useState(false)
  const cls = `model-photo${className ? ` ${className}` : ''}`
  if (!photo || failed) {
    return (
      <span className={cls} style={{ height: size }}>
        <PhoneSilhouette camera={camera} size={size * 0.9} />
      </span>
    )
  }
  return (
    <span className={cls} style={{ height: size }}>
      <img
        src={photo}
        alt=""
        height={size}
        width={Math.round(size * 0.5)}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
      />
    </span>
  )
}
