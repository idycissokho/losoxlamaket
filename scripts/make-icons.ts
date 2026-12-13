// Génère les icônes PWA (PNG 192/512, or et blanc) sans dépendance : rendu par distances signées.
// Usage : node scripts/make-icons.ts
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const GOLD = [0xd4, 0xaf, 0x37]
const GOLD_DEEP = [0x8a, 0x6a, 0x12]
const WHITE = [0xff, 0xff, 0xff]

function crc32(buf: Buffer): number {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size: number, px: (x: number, y: number) => number[]): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b] = px(x + 0.5, y + 0.5)
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = r
      raw[o + 1] = g
      raw[o + 2] = b
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const cover = (d: number, aa: number) => Math.min(1, Math.max(0, 0.5 - d / aa))
function sdRoundRect(x: number, y: number, cx: number, cy: number, hw: number, hh: number, r: number) {
  const qx = Math.abs(x - cx) - hw + r,
    qy = Math.abs(y - cy) - hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}
function sdPoly(x: number, y: number, pts: number[][]) {
  let d = Infinity,
    s = 1
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j],
      [bx, by] = pts[i]
    const ex = bx - ax,
      ey = by - ay,
      wx = x - ax,
      wy = y - ay
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t))
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) s = -s
  }
  return s * d
}

// Dessin sur une grille 48×48 (même dessin que src/components/Logo.tsx), `pad` : zone de sécurité « maskable ».
function icon(size: number, maskable: boolean) {
  const pad = maskable ? 0.2 : 0.04
  const k = (size * (1 - 2 * pad)) / 48
  const off = size * pad
  const aa = 1 / k
  const bolt = [
    [25.5, 15],
    [19, 25],
    [24, 25],
    [22.5, 33],
    [29, 23],
    [24, 23],
  ]
  return png(size, (X, Y) => {
    const x = (X - off) / k,
      y = (Y - off) / k
    let c = WHITE
    const ring = Math.abs(Math.hypot(x - 24, y - 24) - 21.5) - 1.8
    c = mix(c, GOLD, cover(ring, aa))
    const body = Math.abs(sdRoundRect(x, y, 24, 24, 8, 14, 3.5)) - 1.4
    c = mix(c, GOLD_DEEP, cover(body, aa))
    c = mix(c, GOLD, cover(sdPoly(x, y, bolt), aa))
    return c
  })
}

writeFileSync('public/icons/icon-192.png', icon(192, false))
writeFileSync('public/icons/icon-512.png', icon(512, false))
writeFileSync('public/icons/icon-maskable-512.png', icon(512, true))
writeFileSync('public/icons/apple-touch-icon.png', icon(180, true))
console.log('Icônes générées dans public/icons/')
