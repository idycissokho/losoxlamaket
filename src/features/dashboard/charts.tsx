// Graphiques simples en SVG : une seule série (pas de légende), une couleur (or), info-bulle au survol / toucher.
import { useState } from 'react'

export interface Point {
  label: string
  value: number
  hint?: string
}

/** Barres verticales. `format` met en forme la valeur dans l'info-bulle et l'axe. */
export function Bars({
  data,
  format = (v) => String(v),
  height = 180,
  label,
}: {
  data: Point[]
  format?: (v: number) => string
  height?: number
  label: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  const W = 600
  const H = height
  const top = 18
  const bottom = 22
  const plot = H - top - bottom
  const step = W / Math.max(1, data.length)
  const bw = Math.max(3, Math.min(34, step - 4))
  const every = Math.ceil(data.length / 12)
  const h = hover !== null ? data[hover] : null
  return (
    <figure className="db-chart" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" onMouseLeave={() => setHover(null)}>
        {[0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={top + plot * (1 - f)} y2={top + plot * (1 - f)} className="db-grid" />
        ))}
        <line x1={0} x2={W} y1={top + plot} y2={top + plot} className="db-axis" />
        {data.map((d, i) => {
          const bh = d.value ? Math.max(3, (d.value / max) * plot) : 0
          const x = i * step + (step - bw) / 2
          return (
            <g key={i}>
              {bh > 0 && (
                <path
                  className={hover === i ? 'db-bar is-hover' : 'db-bar'}
                  d={`M${x},${top + plot} v${-(bh - 4)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${bh - 4} z`}
                />
              )}
              <rect
                x={i * step}
                y={0}
                width={step}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(hover === i ? null : i)}
              />
              {i % every === 0 && (
                <text x={i * step + step / 2} y={H - 6} className="db-tick" textAnchor="middle">
                  {d.label}
                </text>
              )}
            </g>
          )
        })}
        <text x={2} y={top - 6} className="db-tick">
          {format(max)}
        </text>
      </svg>
      {h && hover !== null && (
        <div className="db-tip" style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}>
          <b>{format(h.value)}</b>
          <span>{h.hint ?? h.label}</span>
        </div>
      )}
    </figure>
  )
}

/** Classement en barres horizontales (pièces, modèles, marques). */
export function Ranking({
  rows,
  format = (v) => String(v),
  empty = 'Rien encore',
}: {
  rows: { label: string; value: number; icon?: React.ReactNode }[]
  format?: (v: number) => string
  empty?: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <p className="db-empty">{empty}</p>
  return (
    <ul className="db-rank">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label} : ${format(r.value)}`}>
          <span className="db-rank-label">
            {r.icon}
            {r.label}
          </span>
          <span className="db-rank-track">
            <span className="db-rank-fill" style={{ transform: `scaleX(${r.value / max})` }} />
          </span>
          <b>{format(r.value)}</b>
        </li>
      ))}
    </ul>
  )
}
