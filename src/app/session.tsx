// Session : utilisateur Firebase + profil Firestore en temps réel.
// La session reste sur le téléphone (persistance Firebase Auth) jusqu'à « Se déconnecter ».
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { usePresenceHeartbeat } from '../lib/presence'
import { disablePush, refreshPushToken } from '../lib/push'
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

  // Jeton push à jour à chaque ouverture (il peut changer côté navigateur).
  useEffect(() => {
    if (user) void refreshPushToken(user.uid)
  }, [user])

  const profileReady = !user || snapshot?.uid === user.uid
  const profile = user && snapshot?.uid === user.uid ? snapshot.profile : null
  // « En ligne » réel : l'appli ouverte le signale toutes les 90 s (users.lastSeen).
  usePresenceHeartbeat(profile ? user?.uid : undefined)

  const value: Session = {
    loading: !authReady || !profileReady,
    user,
    profile,
    logout: async () => {
      await disablePush()
      await signOut(auth)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession(): Session {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession hors de SessionProvider')
  return s
}
