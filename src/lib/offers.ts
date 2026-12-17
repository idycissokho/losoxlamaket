// Offres des boutiquiers (CLAUDE.md §5.1 Boutiquier / Réparateur, §10.2).
import { useCallback, useEffect, useRef, useState } from 'react'
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, type Timestamp } from 'firebase/firestore'
import { callable, notifyServer, uploadMedia } from './api'
import { auth, db } from './firebase'
import type { Recording } from './recorder'
import type { PartRequest } from './requests'
import { listenWithRetry } from './listen'
import { useHidden } from './hidden'

export type Quality = 'original' | 'copie'
/** Qui apporte la pièce, choisi par le boutiquier avec son prix. */
export type Delivery = 'seller' | 'courier'

export interface Offer {
  id: string
  sellerUid: string
  sellerName: string
  sellerPlace: string
  available: boolean
  price: number | null
  quality: Quality | null
  voiceNoteUrl: string | null
  delivery?: Delivery | null
  createdAt: Timestamp | null
}

/** Ce que le réparateur paiera : la pièce seule si le boutiquier apporte, + frais de course si coursier. */
export function offerTotal(o: Pick<Offer, 'price' | 'delivery'>, courseFee: number): number {
  return (o.price ?? 0) + (o.delivery === 'courier' ? courseFee : 0)
}

export interface OfferInput {
  requestId: string
  seller: { uid: string; name: string; place: string }
  available: boolean
  price?: number
  quality?: Quality
  delivery?: Delivery
  voice?: Recording | null
}

/** Une offre par boutiquier et par demande (id = uid) : répondre deux fois met à jour. */
export async function sendOffer(o: OfferInput): Promise<void> {
  const offerRef = doc(db, 'requests', o.requestId, 'offers', o.seller.uid)
  let voiceNoteUrl: string | null = null
  if (o.voice) {
    voiceNoteUrl = await uploadMedia(`offers/${o.seller.uid}/${o.requestId}`, o.voice.blob, o.voice.blob.type || 'audio/webm')
  }
  const existing = await getDoc(offerRef).catch(() => null)
  await setDoc(offerRef, {
    sellerUid: o.seller.uid,
    sellerName: o.seller.name,
    sellerPlace: o.seller.place,
    available: o.available,
    price: o.available ? Math.round(o.price ?? 0) : null,
    quality: o.available ? (o.quality ?? 'original') : null,
    voiceNoteUrl,
    delivery: o.available ? (o.delivery ?? null) : null,
    createdAt: existing?.exists() ? existing.get('createdAt') : serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  await notifyServer('offerCreated', { requestId: o.requestId, offerId: o.seller.uid })
}

export function useOffers(requestId: string | undefined): Offer[] {
  const [state, setState] = useState<{ id?: string; offers: Offer[] }>({ offers: [] })
  useEffect(() => {
    if (!requestId) return
    return onSnapshot(
      collection(db, 'requests', requestId, 'offers'),
      (snap) => setState({ id: requestId, offers: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Offer, 'id'>) })) }),
      (err) => console.error('[offers] liste', err),
    )
  }, [requestId])
  return state.id === requestId ? state.offers : []
}

// flow « choice » : le boutiquier choisit « Je livre » ou « Coursier » (l'ancien client n'envoie rien).
const acceptFn = callable<{ requestId: string; offerId: string; flow: 'choice' }, { courseId: string; amountToCollect: number }>(
  'acceptOffer',
)
export function acceptOffer(requestId: string, offerId: string) {
  return acceptFn({ requestId, offerId, flow: 'choice' })
}

/** Code de livraison à 4 chiffres, lisible seulement par le réparateur. */
export function useDeliveryCode(requestId: string | undefined, enabled: boolean): string | null {
  const [state, setState] = useState<{ id?: string; code: string | null }>({ code: null })
  useEffect(() => {
    if (!requestId || !enabled) return
    return onSnapshot(
      doc(db, 'requests', requestId, 'private', 'delivery'),
      (snap) => setState({ id: requestId, code: (snap.get('code') as string | undefined) ?? null }),
      (err) => console.error('[offers] code', err),
    )
  }, [requestId, enabled])
  return state.id === requestId ? state.code : null
}

// ── Boutiquier ───────────────────────────────────────────────────────────

const OPEN: PartRequest['status'][] = ['envoyee', 'offres_recues']
/** Une demande reste 3 min sur l'accueil des boutiquiers (décision du porteur, déc. 2026) ; sans aucune offre,
 *  le serveur la passe « expiree » au même délai (REQUEST_EXPIRY_MINUTES). */
export const REQUEST_TTL_MIN = 3
/** Demande aux réparateurs : 5 min (décision du porteur, déc. 2026), le temps de chercher dans ses téléphones démontés. */
export const PEER_REQUEST_TTL_MIN = 5
/** Minutes pendant lesquelles une demande reste ouverte (et sur l'accueil de ceux qui peuvent répondre). */
export const requestTtlMin = (r: Pick<PartRequest, 'audience'>) => (r.audience === 'repairers' ? PEER_REQUEST_TTL_MIN : REQUEST_TTL_MIN)

/**
 * Demandes ouvertes des marques vendues (+ « autre »). Une requête `==` par marque :
 * c'est ce que les règles Firestore savent prouver (brandId in me().brands).
 */
export function useSellerInbox(brands: string[] | undefined): { requests: PartRequest[]; ready: boolean; isNew: (id: string) => boolean } {
  const key = [...new Set([...(brands ?? []), 'other'])].sort().join(',')
  const [state, setState] = useState<{ key: string; byBrand: Record<string, PartRequest[]> }>({ key: '', byBrand: {} })
  // Demandes déjà là au premier chargement de CHAQUE marque : pas d'alarme pour elles. Par marque, pour qu'une
  // marque dont l'écoute échoue (réseau, droits) ne bloque pas l'alarme des autres.
  const baseline = useRef<{ brands: Set<string>; ids: Set<string> }>({ brands: new Set(), ids: new Set() })
  useEffect(() => {
    const ids = key.split(',').filter(Boolean)
    const unsubs = ids.map((brandId) =>
      listenWithRetry(
        query(collection(db, 'requests'), where('brandId', '==', brandId), where('status', 'in', OPEN)),
        (snap) => {
          // Les demandes adressées aux réparateurs ne sont pas pour les boutiquiers.
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PartRequest, 'id'>) }))
            .filter((r) => r.audience !== 'repairers')
          const b = baseline.current
          if (!b.brands.has(brandId)) {
            b.brands.add(brandId)
            list.forEach((r) => b.ids.add(r.id))
          }
          setState((s) => ({ key, byBrand: { ...(s.key === key ? s.byBrand : {}), [brandId]: list } }))
        },
        `[seller] demandes ${brandId}`,
      ),
    )
    return () => unsubs.forEach((u) => u())
  }, [key])
  const lists = state.key === key ? state.byBrand : {}
  const requests = Object.values(lists)
    .flat()
    .sort((a, b) => (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER))
  const isNew = useCallback((id: string) => !baseline.current.ids.has(id), [])
  // Seulement les dernières demandes : au-delà de 3 min elles quittent l'accueil (le serveur les expire ;
  // elles restent dans l'historique). Une demande prise par une autre boutique sort déjà de la liste (statut).
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(t)
  }, [])
  const hidden = useHidden(auth.currentUser?.uid)
  const recent = requests.filter((r) => !hidden.has(r.id) && (!r.createdAt || now - r.createdAt.toMillis() < requestTtlMin(r) * 60_000))
  return { requests: recent, ready: Object.keys(lists).length > 0, isNew }
}

/**
 * Réparateur : les demandes que ses collègues adressent aux réparateurs (décision du porteur, déc. 2026),
 * toutes marques, sauf les siennes. Mêmes règles que les boutiquiers, mais 5 min sur l'accueil ; « Supprimer ».
 */
export function useRepairerInbox(uid: string | undefined): { requests: PartRequest[]; ready: boolean; isNew: (id: string) => boolean } {
  const [state, setState] = useState<{ uid?: string; list: PartRequest[] }>({ list: [] })
  const baseline = useRef<{ uid?: string; ids: Set<string> }>({ ids: new Set() })
  useEffect(() => {
    if (!uid) return
    return listenWithRetry(
      query(collection(db, 'requests'), where('audience', '==', 'repairers'), where('status', 'in', OPEN)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PartRequest, 'id'>) }))
          .filter((r) => r.repairerUid !== uid)
          .sort((a, b) => (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER))
        if (baseline.current.uid !== uid) baseline.current = { uid, ids: new Set(list.map((r) => r.id)) }
        setState({ uid, list })
      },
      '[repairer] demandes des collègues',
    )
  }, [uid])
  const isNew = useCallback((id: string) => !baseline.current.ids.has(id), [])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(t)
  }, [])
  const hidden = useHidden(uid)
  const ready = state.uid === uid && !!uid
  const list = ready ? state.list : []
  const recent = list.filter((r) => !hidden.has(r.id) && (!r.createdAt || now - r.createdAt.toMillis() < requestTtlMin(r) * 60_000))
  return { requests: recent, ready, isNew }
}

/** Mes offres acceptées : pièces à préparer pour le coursier. */
export function useSellerAccepted(uid: string | undefined): { list: PartRequest[]; ready: boolean } {
  const [state, setState] = useState<{ uid?: string; list: PartRequest[] }>({ list: [] })
  useEffect(() => {
    if (!uid) return
    return listenWithRetry(
      query(
        collection(db, 'requests'),
        where('acceptedSellerUid', '==', uid),
        where('status', 'in', ['offre_acceptee', 'course_ouverte', 'course_prise', 'piece_recuperee', 'livree']),
      ),
      (snap) => setState({ uid, list: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartRequest, 'id'>) })) }),
      '[seller] acceptées',
    )
  }, [uid])
  // ready : la première liste est arrivée (sinon toutes les ventes en cours passeraient pour « nouvelles »).
  return state.uid === uid ? { list: state.list, ready: true } : { list: [], ready: false }
}

/** Ma réponse à une demande (pour afficher « déjà répondu »). */
export function useMyOffer(requestId: string, uid: string | undefined): Offer | null | undefined {
  const [state, setState] = useState<{ k?: string; offer: Offer | null }>({ offer: null })
  const k = `${requestId}:${uid}`
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'requests', requestId, 'offers', uid),
      (snap) => setState({ k, offer: snap.exists() ? ({ id: snap.id, ...snap.data() } as Offer) : null }),
      () => setState({ k, offer: null }),
    )
  }, [requestId, uid, k])
  return state.k === k ? state.offer : undefined
}
