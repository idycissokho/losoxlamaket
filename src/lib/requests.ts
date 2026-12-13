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
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from './firebase'
import type { Recording } from './recorder'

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
    photoUrl,
    voiceNoteUrl,
    status: 'envoyee',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return docRef.id
}

async function upload(path: string, blob: Blob, contentType: string): Promise<string> {
  const r = ref(storage, path)
  await uploadBytes(r, blob, { contentType })
  return getDownloadURL(r)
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
  return { requests: state.uid === uid ? state.requests : [], loading: state.uid !== uid }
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
