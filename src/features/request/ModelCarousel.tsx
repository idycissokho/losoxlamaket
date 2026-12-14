// Choix du modèle : carrousel horizontal aimanté (refonte §7.2). La photo du centre est en grand,
// les voisines plus petites et inclinées. Toucher le centre = choisir ; toucher une voisine = la centrer.
// Perf (§7.3 bis) : défilement natif + scroll-snap ; inclinaison par animation CSS liée au défilement
// (thread compositeur) ou, à défaut, un rAF qui n'écrit que transform/opacity.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ModelPhoto } from '../../components/ModelPhoto'
import { easeOut } from '../../motion/variants'

export interface CarouselItem {
  id: string
  name: string
  sub?: string
  photo?: string | null
  camera?: string | null
  /** Identifiant de transition « héros » partagé avec l'écran suivant. */
  layoutId: string
}

interface Props {
  items: CarouselItem[]
  onChoose: (item: CarouselItem) => void
}

const scrollTimelines = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: view()')

function photoHeight(): number {
  if (typeof window === 'undefined') return 300
  const slideW = Math.min(Math.max(window.innerWidth * 0.46, 140), 210)
  return Math.round(Math.min(slideW * 1.7, Math.max(window.innerHeight * 0.4, 180)))
}

export function ModelCarousel({ items, onChoose }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const reduce = useReducedMotion()
  const [h] = useState(photoHeight)

  // Diapo au centre : une bande de 2 % au milieu du carrousel (pas de calcul à chaque défilement).
  useEffect(() => {
    const root = scroller.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i))
      },
      { root, rootMargin: '0px -49% 0px -49%', threshold: 0 },
    )
    root.querySelectorAll('.carousel-slide').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [items])

  // Repli sans animation CSS liée au défilement (Safari < 26, vieux WebView).
  useLayoutEffect(() => {
    const root = scroller.current
    if (!root || scrollTimelines || reduce) return
    const slides = Array.from(root.querySelectorAll<HTMLElement>('.carousel-slide'))
    let centers = slides.map((s) => s.offsetLeft + s.offsetWidth / 2)
    const width = slides[0]?.offsetWidth ?? 1
    let raf = 0
    const update = () => {
      raf = 0
      const mid = root.scrollLeft + root.clientWidth / 2
      slides.forEach((s, i) => {
        const d = Math.max(-1, Math.min(1, (centers[i] - mid) / width))
        const card = s.firstElementChild as HTMLElement
        card.style.transform = `scale(${1 - 0.26 * Math.abs(d)}) rotate(${7 * d}deg)`
        card.style.opacity = String(1 - 0.35 * Math.abs(d))
      })
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    const onResize = () => {
      centers = slides.map((s) => s.offsetLeft + s.offsetWidth / 2)
      onScroll()
    }
    update()
    root.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      root.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      cancelAnimationFrame(raf)
    }
  }, [items, reduce])

  // Callback stable : quand la diapo centrale change, seules les 2 diapos concernées se re-rendent.
  const activeRef = useRef(active)
  const onChooseRef = useRef(onChoose)
  useLayoutEffect(() => {
    activeRef.current = active
    onChooseRef.current = onChoose
  })
  const tap = useCallback(
    (i: number) => {
      // On choisit si la diapo touchée est l'active OU si elle est réellement au centre à l'instant du toucher
      // (l'observateur peut avoir un temps de retard, et pendant l'entrée de l'écran la mesure bouge) :
      // le gros téléphone du milieu répond toujours. Sinon on la ramène au centre.
      if (i === activeRef.current) return onChooseRef.current(items[i])
      const root = scroller.current
      const slide = root?.children[i] as HTMLElement | undefined
      if (root && slide) {
        const r = root.getBoundingClientRect()
        const sr = slide.getBoundingClientRect()
        if (Math.abs(sr.left + sr.width / 2 - (r.left + r.width / 2)) < sr.width / 2) return onChooseRef.current(items[i])
      }
      scroller.current?.children[i]?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
    },
    [items, reduce],
  )

  const current = items[active]
  return (
    <div className="carousel-wrap">
      <motion.div
        ref={scroller}
        className={`carousel${scrollTimelines ? ' has-timeline' : ''}`}
        layoutScroll
        role="listbox"
        aria-label="Modèles"
        style={{ ['--photo-h' as string]: `${h}px` }}
      >
        {items.map((it, i) => (
          <Slide key={it.id} item={it} index={i} active={i === active} h={h} onTap={tap} />
        ))}
      </motion.div>

      {current && (
        <motion.div
          key={current.id}
          className="carousel-name"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: easeOut }}
          aria-live="polite"
        >
          <span className="carousel-title">{current.name}</span>
          {current.sub && <span className="carousel-sub">{current.sub}</span>}
        </motion.div>
      )}
    </div>
  )
}

interface SlideProps {
  item: CarouselItem
  index: number
  active: boolean
  h: number
  onTap: (i: number) => void
}

const Slide = memo(function Slide({ item, index, active, h, onTap }: SlideProps) {
  return (
    <div className={`carousel-slide${active ? ' is-active' : ''}`} data-i={index}>
      <div className="carousel-card">
        <button
          type="button"
          role="option"
          aria-selected={active}
          aria-label={item.name}
          className="carousel-hit"
          style={{ ['--i' as string]: Math.min(index, 5) }}
          onClick={() => onTap(index)}
        >
          {active && <span className="halo" />}
          {/* Seule la diapo centrale porte le layoutId : Motion n'a qu'un élément à mesurer au changement d'écran. */}
          {active ? (
            <motion.span layoutId={item.layoutId} className="carousel-photo">
              <ModelPhoto photo={item.photo} camera={item.camera} size={h} eager={index < 3} />
            </motion.span>
          ) : (
            <span className="carousel-photo">
              <ModelPhoto photo={item.photo} camera={item.camera} size={h} eager={index < 3} />
            </span>
          )}
        </button>
      </div>
    </div>
  )
})
