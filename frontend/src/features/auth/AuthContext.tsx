import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, refreshSession, setAccessToken, setSignedOutHandler, type AuthReply, type User } from '../../lib/api'

interface AuthState {
  user: User | null
  loading: boolean
  signIn: (path: 'login' | 'register', body: object) => Promise<void>
  signOut: () => Promise<void>
  setUser: (user: User) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const queries = useQueryClient()

  useEffect(() => {
    setSignedOutHandler(() => { setUser(null); queries.clear() })
    refreshSession()
      .then((reply) => setUser(reply.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [queries])

  async function signIn(path: 'login' | 'register', body: object) {
    const { data } = await api.post<AuthReply>(`/auth/${path}`, body)
    setAccessToken(data.access_token)
    setUser(data.user)
  }

  async function signOut() {
    await api.post('/auth/logout')
    setAccessToken(null)
    setUser(null)
    queries.clear() // never leave one person's data for the next
  }

  return <AuthContext.Provider value={{ user, loading, signIn, signOut, setUser }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
