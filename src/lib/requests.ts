// Demandes de pièces : types, statuts, accès Firestore (CLAUDE.md §4, §10.2).
import { useEffect, useState } from 'react'
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import { callable, notifyServer, uploadMedia } from './api'
import { useHidden } from './hidden'
import { db } from './firebase'
import type { Quality } from './offers'
import type { Recording } from './recorder'

/** À qui part la demande : les boutiquiers (défaut) ou les autres réparateurs (décision du porteur, déc. 2026). */
export type Audience = 'sellers' | 'repairers'

/** Pièce hors catalogue : le réparateur tape son nom (`partName`). */
export const OTHER_PART = 'other'

/** Qualité voulue par le réparateur : « any » = les deux conviennent (choix par défaut). */
export type WantedQuality = Quality | 'any'

export type RequestStatus =
  | 'envoyee'
  | 'offres_recues'
  | 'offre_acceptee'
  | 'course_ouverte'
  | 'course_prise'
  | 'piece_recuperee'
  | 'livree'
  | 'cloturee'
  | 'annulee'
  | 'expiree'

export interface PartRequest {
  id: string
  repairerUid: string
  repairerName: string
  repairerPlace: string
  brandId: string
  modelId: string | null
  modelName: string
  partId: string
  partName?: string | null
  audience?: Audience
  quality?: WantedQuality
  photoUrl: string | null
  voiceNoteUrl: string | null
  status: RequestStatus
  acceptedOfferId?: string
  acceptedSellerUid?: string
  courseId?: string
  courierUid?: string
  amountToCollect?: number
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
  /** Offre acceptée sans coursier actif : le boutiquier livre lui-même (ou attend qu'un coursier revienne). */
  noCourier?: boolean
}

export const CANCELLABLE: RequestStatus[] = ['envoyee', 'offres_recues']
export const ACTIVE: RequestStatus[] = ['envoyee', 'offres_recues', 'offre_acceptee', 'course_ouverte', 'course_prise', 'piece_recuperee']

export interface NewRequest {
  repairerUid: string
  repairerName: string
  repairerPlace: string
  brandId: string
  modelId: string | null
  modelName: string
  partId: string
  partName: string | null
  audience: Audience
  quality: WantedQuality
  photo: Blob | null
  voice: Recording | null
}

/** Crée la demande : envoie d'abord les pièces jointes (compressées), puis le document. */
export async function createRequest(r: NewRequest): Promise<string> {
  const docRef = doc(collection(db, 'requests'))
  const [photoUrl, voiceNoteUrl] = await Promise.all([
    r.photo ? upload(`requests/${r.repairerUid}/${docRef.id}.jpg`, r.photo, 'image/jpeg') : null,
    r.voice ? upload(`requests/${r.repairerUid}/${docRef.id}-voice`, r.voice.blob, r.voice.blob.type || 'audio/webm') : null,
  ])
  await setDoc(docRef, {
    repairerUid: r.repairerUid,
    repairerName: r.repairerName,
    repairerPlace: r.repairerPlace,
    brandId: r.brandId,
    modelId: r.modelId,
    modelName: r.modelName,
    partId: r.partId,
    partName: r.partId === OTHER_PART ? (r.partName ?? '').trim().slice(0, 40) : null,
    audience: r.audience,
    quality: r.quality,
    photoUrl,
    voiceNoteUrl,
    status: 'envoyee',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  await notifyServer('requestCreated', { requestId: docRef.id })
  return docRef.id
}

function upload(path: string, blob: Blob, contentType: string): Promise<string> {
  return uploadMedia(path, blob, contentType)
}

export function cancelRequest(id: string): Promise<void> {
  return updateDoc(doc(db, 'requests', id), { status: 'annulee', updatedAt: serverTimestamp() })
}

export function useMyRequests(uid: string | undefined): { requests: PartRequest[]; loading: boolean } {
  const [state, setState] = useState<{ uid?: string; requests: PartRequest[] }>({ requests: [] })
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      query(collection(db, 'requests'), where('repairerUid', '==', uid), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setState({ uid, requests: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartRequest, 'id'>) })) }),
      (err) => console.error('[requests] liste', err),
    )
  }, [uid])
  // Lignes « supprimées » (menu ⋯) : retirées de ses écrans.
  const hidden = useHidden(uid)
  const list = state.uid === uid ? state.requests : []
  return { requests: hidden.size ? list.filter((r) => !hidden.has(r.id)) : list, loading: state.uid !== uid }
}

export function useRequest(id: string | undefined): { request: PartRequest | null; loading: boolean } {
  const [state, setState] = useState<{ id?: string; request: PartRequest | null }>({ request: null })
  useEffect(() => {
    if (!id) return
    return onSnapshot(
      doc(db, 'requests', id),
      (snap) => setState({ id, request: snap.exists() ? { id: snap.id, ...(snap.data() as Omit<PartRequest, 'id'>) } : null }),
      (err) => {
        console.error('[requests] détail', err)
        setState({ id, request: null })
      },
    )
  }, [id])
  return { request: state.id === id ? state.request : null, loading: state.id !== id }
}

/** Sans réponse au bout de 3 min, la demande expire (décision du porteur, déc. 2026) ; 5 min si elle est faite
 *  aux réparateurs (même source que l'accueil : offers.ts requestTtlMin, et le serveur : config.expiry_minutes). */
export const requestExpiryMs = (r: Pick<PartRequest, 'audience'>) => (r.audience === 'repairers' ? 5 : 3) * 60_000
const checkRequest = callable<{ requestId: string }, { status: string }>('checkRequest')

/** Le réparateur n'attend pas la tâche planifiée : à 3 min, l'appli demande au serveur d'expirer
 *  ses demandes toujours sans offre (le statut « Expirée » arrive alors en direct). */
export function useExpireWatch(requests: Pick<PartRequest, 'id' | 'status' | 'createdAt' | 'audience'>[]) {
  const sig = requests
    .filter((r) => r.status === 'envoyee' && r.createdAt)
    .map((r) => `${r.id}:${r.createdAt!.toMillis() + requestExpiryMs(r)}`)
    .join(',')
  useEffect(() => {
    if (!sig) return
    const timers = sig.split(',').map((item) => {
      const [id, expiresAt] = item.split(':')
      const wait = Math.max(0, Number(expiresAt) + 2_000 - Date.now())
      return setTimeout(() => void checkRequest({ requestId: id }).catch((e) => console.warn('[requests] expiration', e)), wait)
    })
    return () => timers.forEach(clearTimeout)
  }, [sig])
}
