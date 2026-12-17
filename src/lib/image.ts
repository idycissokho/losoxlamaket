// Compression des photos avant envoi : ≤ 150 Ko (les forfaits data coûtent cher).

export const MAX_IMAGE_BYTES = 150 * 1024

export async function compressImage(
  file: Blob,
  opts: { maxSide?: number; maxBytes?: number; type?: 'image/jpeg' | 'image/webp' } = {},
): Promise<Blob> {
  const maxSide = opts.maxSide ?? 1024
  const maxBytes = opts.maxBytes ?? MAX_IMAGE_BYTES
  // WebP garde la transparence (photos détourées du catalogue) ; un navigateur qui ne sait pas l'écrire rend du PNG, refusé ici.
  const type = opts.type ?? 'image/jpeg'
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  let side = maxSide
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h)
    for (const q of [0.8, 0.65, 0.5, 0.4]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, q))
      if (blob && blob.type === type && blob.size <= maxBytes) {
        bitmap.close()
        return blob
      }
    }
    side = Math.round(side * 0.75)
  }
  bitmap.close()
  throw new Error('Image impossible à compresser sous la limite')
}
