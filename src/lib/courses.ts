// Courses : lecture temps réel et actions (toutes côté serveur : CLAUDE.md §10.3).
import { useEffect, useRef, useState } from 'react'
import { collection, doc, limit, onSnapshot, orderBy, query, where, type Timestamp } from 'firebase/firestore'
import { callable, notifyServer } from './api'
import { db } from './firebase'
import type { UserProfile } from './types'
import { listenWithRetry } from './listen'
import { useHidden } from './hidden'

// a_choisir : le boutiquier choisit « Je livre » ou « Coursier » (sans choix sous 60 s, les coursiers sont alertés).
export type CourseStatus = 'a_choisir' | 'ouverte' | 'sans_coursier' | 'prise' | 'piece_recuperee' | 'livree' | 'cloturee'
export type CourseMode = 'courier' | 'seller' | null

import type { Audience } from './requests'

export interface Course {
  id: string
  requestId: string
  sellerUid: string
  sellerName: string
  repairerUid: string
  repairerName: string
  courierUid: string | null
  courierName?: string
  pickupPlace: string
  dropoffPlace: string
  partId: string
  /** « Autre pièce » : nom tapé par le réparateur. */
  partName?: string | null
  /** « repairers » : pièce vendue par un réparateur (demande aux réparateurs). */
  audience?: Audience
  modelName: string
  status: CourseStatus
  /** Qui livre : un coursier, ou le boutiquier lui-même. */
  mode?: CourseMode
  openedAt?: Timestamp | null
  lastReminderAt?: Timestamp | null
  reminders?: number
  autoOpened?: boolean
  /** Aucun coursier actif quand le réparateur a accepté. */
  noCourier?: boolean
  fee: number
  piecePrice: number
  amountToCollect: number
  paymentStatus: 'pending' | 'collected' | 'handed_to_seller'
  createdAt: Timestamp | null
  takenAt?: Timestamp | null
  pickedUpAt?: Timestamp | null
  deliveredAt?: Timestamp | null
  paidAt?: Timestamp | null
  expiredAt?: Timestamp | null
  /** Historique : qualité vendue et heure de la demande (courses créées depuis déc. 2026). */
  quality?: 'original' | 'copie' | null
  requestedAt?: Timestamp | null
  delivery?: 'seller' | 'courier' | null
}

export interface OpenCourse {
  id: string
  sellerUid: string
  sellerName: string
  pickupPlace: string
  /** Détail montré avant de prendre (courses ouvertes depuis déc. 2026). */
  repairerName?: string
  dropoffPlace?: string
  modelName?: string
  partId: string
  partName?: string | null
  fee: number
  amountToCollect: number
  createdAt: Timestamp | null
}

function useLive<T>(key: string | null, subscribe: (set: (v: T) => void) => () => void, empty: T): { value: T; ready: boolean } {
  const [state, setState] = useState<{ key: string | null; value: T }>({ key: null, value: empty })
  useEffect(() => {
    if (!key) return
    return subscribe((value) => setState({ key, value }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` résume les dépendances
  }, [key])
  return state.key === key && key ? { value: state.value, ready: true } : { value: empty, ready: false }
}

export function useOpenCourses(enabled: boolean) {
  return useLive<OpenCourse[]>(
    enabled ? 'open' : null,
    (set) =>
      listenWithRetry(
        query(collection(db, 'openCourses'), orderBy('createdAt', 'desc'), limit(20)),
        (snap) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OpenCourse, 'id'>) }))),
        '[courses] ouvertes',
      ),
    [],
  )
}

/** Une course ouverte que personne ne prend disparaît au bout de 2 min (décision du porteur, déc. 2026). */
export const OPEN_COURSE_TTL_S = 120

export function openCourseAge(o: OpenCourse, now: number): number {
  return o.createdAt ? (now - o.createdAt.toMillis()) / 1000 : 0
}

/**
 * Courses ouvertes encore valables : celles de plus de 2 min sont cachées aussitôt, et le serveur
 * est prévenu (sweepOpenCourses) pour les retirer de la file sans attendre la tâche planifiée.
 */
export function useFreshOpenCourses(enabled: boolean) {
  const { value, ready } = useOpenCourses(enabled)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])
  const fresh = value.filter((o) => openCourseAge(o, now) < OPEN_COURSE_TTL_S)
  const stale = value.length - fresh.length
  const lastSweep = useRef(0)
  useEffect(() => {
    if (!stale || Date.now() - lastSweep.current < 30_000) return
    lastSweep.current = Date.now()
    sweepOpenCourses({}).catch((e) => console.warn('[courses] nettoyage', e))
  }, [stale, now])
  return { value: fresh, ready, now }
}

export function useCourse(id: string | null | undefined) {
  return useLive<Course | null>(
    id ?? null,
    (set) =>
      onSnapshot(
        doc(db, 'courses', id!),
        (snap) => set(snap.exists() ? ({ id: snap.id, ...snap.data() } as Course) : null),
        // Plus le droit de la lire (course d'un autre) : « aucune course » plutôt qu'un écran bloqué.
        (err) => {
          console.error('[courses] course', err)
          set(null)
        },
      ),
    null,
  )
}

export function useCourierHistory(uid: string | undefined) {
  return useLive<Course[]>(
    uid ? `hist:${uid}` : null,
    (set) =>
      onSnapshot(
        query(collection(db, 'courses'), where('courierUid', '==', uid), orderBy('takenAt', 'desc'), limit(30)),
        (snap) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }))),
        (err) => console.error('[courses] historique', err),
      ),
    [],
  )
}

/** Courses en cours du coursier (jusqu'à 3) : une course en cours ne cache plus les nouvelles. */
export function useMyActiveCourses(uid: string | undefined) {
  return useLive<Course[]>(
    uid ? `active:${uid}` : null,
    (set) =>
      listenWithRetry(
        query(collection(db, 'courses'), where('courierUid', '==', uid), where('status', 'in', ['prise', 'piece_recuperee'])),
        (snap) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }))),
        '[courses] en cours',
      ),
    [],
  )
}

/** Historique d'un acteur : ses courses (vendues, achetées ou livrées), les plus récentes d'abord. */
export function useMyCourses(field: 'sellerUid' | 'repairerUid' | 'courierUid', uid: string | undefined) {
  const hidden = useHidden(uid)
  const live = useLive<Course[]>(
    uid ? `mine:${field}:${uid}` : null,
    (set) =>
      listenWithRetry(
        query(collection(db, 'courses'), where(field, '==', uid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => set(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }))),
        '[courses] historique',
      ),
    [],
  )
  // Lignes « supprimées » (menu ⋯) : retirées de ses écrans.
  return hidden.size ? { ...live, value: live.value.filter((c) => !hidden.has(c.id)) } : live
}

export function useUser(uid: string | null | undefined) {
  return useLive<UserProfile | null>(
    uid ?? null,
    (set) =>
      onSnapshot(
        doc(db, 'users', uid!),
        (snap) => set(snap.exists() ? (snap.data() as UserProfile) : null),
        (err) => console.error('[courses] profil', err),
      ),
    null,
  )
}

/** Coursiers en attente de validation (administrateur). */
export function usePendingCouriers(enabled: boolean) {
  return useLive<(UserProfile & { uid: string })[]>(
    enabled ? 'pending' : null,
    (set) =>
      onSnapshot(
        query(collection(db, 'users'), where('role', '==', 'courier'), where('courier.status', '==', 'pending')),
        (snap) => set(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as UserProfile) }))),
        (err) => console.error('[admin] coursiers', err),
      ),
    [],
  )
}

const call = <I, O>(name: string) => callable<I, O>(name)

export const claimCourse = call<{ courseId: string }, { ok: boolean }>('claimCourse')
export const confirmPickup = call<{ courseId: string }, { ok: boolean }>('confirmPickup')
export const deliverCourse = call<
  { courseId: string; code: string },
  { ok: true; amountToCollect: number; fee: number } | { ok: false; attemptsLeft: number }
>('deliverCourse')
export const callCourier = call<{ courseId: string }, { ok: boolean }>('callCourier')
/** Efface une course restée en mémoire alors qu'elle n'est plus au coursier (il revoit les courses ouvertes). */
export const courierSync = call<Record<string, never>, { cleared: boolean }>('courierSync')
/** Retire de la file les courses ouvertes de plus de 2 min (le serveur vérifie l'heure). */
export const sweepOpenCourses = call<Record<string, never>, { removed: number }>('sweepOpenCourses')
/** Le coursier abandonne avant d'avoir la pièce : la course repart aux autres. */
export const releaseCourse = call<{ courseId: string }, { ok: boolean }>('releaseCourse')
export const sellerDelivers = call<{ courseId: string }, { ok: boolean; amountToCollect: number }>('sellerDelivers')
export const confirmPayment = call<{ courseId: string }, { ok: boolean }>('confirmPayment')
export const rateCourier = call<{ courseId: string; stars: number }, { ok: boolean }>('rateCourier')
export const setCourierStatus = call<{ uid: string; status: 'active' | 'suspended' | 'refused' }, { ok: boolean }>('setCourierStatus')

export function isToday(t: Timestamp | null | undefined): boolean {
  if (!t) return false
  const d = t.toDate()
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

/** Délai d'attente (affichage du compte à rebours) ; le serveur fait foi (courierWaitSeconds). */
export const COURIER_WAIT_MS = 60_000

/** Heure à laquelle courseTick doit être appelé : choix du boutiquier dépassé, ou coursier qui ne vient pas. */
export function courseDeadline(c: Course | null): number | null {
  if (!c) return null
  const base = c.status === 'a_choisir' ? c.createdAt : c.status === 'ouverte' ? (c.lastReminderAt ?? c.openedAt) : null
  return base ? base.toMillis() + COURIER_WAIT_MS : null
}

/** Pas de planificateur côté serveur : l'appli ouverte (boutiquier ou réparateur) réveille le serveur à
 * l'échéance, puis toutes les 15 s tant que rien ne change (horloge du téléphone en avance, API endormie). */
export function useCourseTick(course: Course | null): void {
  const deadline = courseDeadline(course)
  const id = course?.id
  useEffect(() => {
    if (!id || !deadline) return
    let every: number | undefined
    const fire = () => void notifyServer('courseTick', { courseId: id })
    const first = window.setTimeout(
      () => {
        fire()
        every = window.setInterval(fire, 15_000)
      },
      Math.max(0, deadline - Date.now()) + 1500,
    )
    return () => {
      window.clearTimeout(first)
      window.clearInterval(every)
    }
  }, [id, deadline])
}
