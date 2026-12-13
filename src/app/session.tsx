// Session : utilisateur Firebase + profil Firestore en temps réel.
// La session reste sur le téléphone (persistance Firebase Auth) jusqu'à « Se déconnecter ».
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import type { UserProfile } from '../lib/types'

interface Session {
  loading: boolean
  user: User | null
  profile: UserProfile | null
  logout: () => Promise<void>
}

const Ctx = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  // Profil associé à un uid : il n'est « prêt » que s'il correspond à l'utilisateur courant.
  const [snapshot, setSnapshot] = useState<{ uid: string; profile: UserProfile | null } | null>(null)

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setAuthReady(true)
      }),
    [],
  )

  useEffect(() => {
    if (!user) return
    const uid = user.uid
    return onSnapshot(
      doc(db, 'users', uid),
      (snap) => setSnapshot({ uid, profile: snap.exists() ? (snap.data() as UserProfile) : null }),
      (err) => {
        console.error('[session] profil', err)
        setSnapshot({ uid, profile: null })
      },
    )
  }, [user])

  const profileReady = !user || snapshot?.uid === user.uid
  const profile = user && snapshot?.uid === user.uid ? snapshot.profile : null

  const value: Session = {
    loading: !authReady || !profileReady,
    user,
    profile,
    logout: () => signOut(auth),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession(): Session {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession hors de SessionProvider')
  return s
}
