import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { AuthContext, type AuthContextValue, type UserRole } from '@/app/authContext'
import { convexClient } from '@/lib/convex'

const SESSION_STORAGE_KEY = 'curvis_session_token'
const SANDBOX_STORAGE_KEY = 'curvis_is_sandbox'

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // Ignore storage restrictions.
  }
}

function ConnectedAuthProvider({ children }: { children: ReactNode }) {
  const [sessionToken, setSessionToken] = useState<string | null>(() => readStoredToken())
  const [isSandboxPref, setIsSandboxPref] = useState(false)

  const currentUser = useQuery(
    api.auth.currentUser,
    sessionToken ? { sessionToken } : 'skip',
  )

  const loginAction = useAction(api.auth.login)
  const loginSchoolPicAction = useAction(api.auth.loginSchoolPic)
  const logoutMutation = useMutation(api.auth.logout)

  // Derive active session & partition without calling setState inside effects.
  const effectiveSessionToken = sessionToken && currentUser === null ? null : sessionToken
  const effectiveIsSandbox = currentUser ? currentUser.isSandbox : isSandboxPref

  useEffect(() => {
    writeStorage(SESSION_STORAGE_KEY, effectiveSessionToken)
  }, [effectiveSessionToken])

  useEffect(() => {
    // Clear legacy sandbox toggle key so logged-out visits always default to the main Semarang dataset.
    writeStorage(SANDBOX_STORAGE_KEY, null)
  }, [])

  const login = useCallback(
    async (input: { email: string; password: string; expectedRole?: UserRole }) => {
      const prevToken = effectiveSessionToken
      const res = await loginAction(input)
      setSessionToken(res.sessionToken)
      setIsSandboxPref(res.user.isSandbox)
      if (prevToken && prevToken !== res.sessionToken) {
        void logoutMutation({ sessionToken: prevToken }).catch(() => {})
      }
      return res.user
    },
    [effectiveSessionToken, loginAction, logoutMutation],
  )

  const loginSchoolPic = useCallback(
    async (input: { schoolId: Id<'schools'>; pin: string }) => {
      const prevToken = effectiveSessionToken
      const res = await loginSchoolPicAction(input)
      setSessionToken(res.sessionToken)
      setIsSandboxPref(res.user.isSandbox)
      if (prevToken && prevToken !== res.sessionToken) {
        void logoutMutation({ sessionToken: prevToken }).catch(() => {})
      }
      return res.user
    },
    [effectiveSessionToken, loginSchoolPicAction, logoutMutation],
  )

  const logout = useCallback(async () => {
    const token = effectiveSessionToken
    setSessionToken(null)
    setIsSandboxPref(false)
    if (token) {
      try {
        await logoutMutation({ sessionToken: token })
      } catch {
        // Session already cleared locally.
      }
    }
  }, [logoutMutation, effectiveSessionToken])

  const value = useMemo<AuthContextValue>(
    () => ({
      isConvexReady: true,
      sessionToken: effectiveSessionToken,
      user: currentUser ?? null,
      isLoadingUser: Boolean(sessionToken) && currentUser === undefined,
      isSandbox: effectiveIsSandbox,
      login,
      loginSchoolPic,
      logout,
    }),
    [
      effectiveSessionToken,
      currentUser,
      sessionToken,
      effectiveIsSandbox,
      login,
      loginSchoolPic,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function OfflineAuthProvider({ children }: { children: ReactNode }) {
  const unavailable = async (): Promise<never> => {
    throw new Error('Layanan autentikasi sedang tidak terhubung. Coba beberapa saat lagi.')
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      isConvexReady: false,
      sessionToken: null,
      user: null,
      isLoadingUser: false,
      isSandbox: false,
      login: unavailable,
      loginSchoolPic: unavailable,
      logout: async () => {},
    }),
    [],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return convexClient ? (
    <ConnectedAuthProvider>{children}</ConnectedAuthProvider>
  ) : (
    <OfflineAuthProvider>{children}</OfflineAuthProvider>
  )
}
