import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useMutation, useQuery } from 'convex/react'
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

function readStoredSandbox(): boolean {
  try {
    return window.localStorage.getItem(SANDBOX_STORAGE_KEY) === 'true'
  } catch {
    return false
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
  const [isSandboxPref, setIsSandboxPref] = useState<boolean>(() => readStoredSandbox())

  const currentUser = useQuery(
    api.auth.currentUser,
    sessionToken ? { sessionToken } : 'skip',
  )

  const loginMutation = useMutation(api.auth.login)
  const loginSchoolPicMutation = useMutation(api.auth.loginSchoolPic)
  const switchSandboxMutation = useMutation(api.auth.switchSandboxRole)
  const logoutMutation = useMutation(api.auth.logout)

  // Derive active session & partition without calling setState inside effects.
  const effectiveSessionToken = sessionToken && currentUser === null ? null : sessionToken
  const effectiveIsSandbox = currentUser ? currentUser.isSandbox : isSandboxPref

  useEffect(() => {
    writeStorage(SESSION_STORAGE_KEY, effectiveSessionToken)
  }, [effectiveSessionToken])

  useEffect(() => {
    writeStorage(SANDBOX_STORAGE_KEY, effectiveIsSandbox ? 'true' : 'false')
  }, [effectiveIsSandbox])

  const setIsSandbox = useCallback((next: boolean) => {
    setIsSandboxPref(next)
  }, [])

  const login = useCallback(
    async (input: { email: string; password: string; expectedRole?: UserRole }) => {
      const res = await loginMutation(input)
      setSessionToken(res.sessionToken)
      setIsSandboxPref(res.user.isSandbox)
      return res.user
    },
    [loginMutation],
  )

  const loginSchoolPic = useCallback(
    async (input: { schoolId: Id<'schools'>; pin: string }) => {
      const res = await loginSchoolPicMutation(input)
      setSessionToken(res.sessionToken)
      setIsSandboxPref(res.user.isSandbox)
      return res.user
    },
    [loginSchoolPicMutation],
  )

  const switchSandboxRole = useCallback(
    async (input: {
      role: UserRole
      kitchenId?: Id<'sppgKitchens'>
      schoolId?: Id<'schools'>
    }) => {
      const res = await switchSandboxMutation(input)
      setSessionToken(res.sessionToken)
      setIsSandboxPref(true)
      return res.user
    },
    [switchSandboxMutation],
  )

  const logout = useCallback(async () => {
    const token = effectiveSessionToken
    setSessionToken(null)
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
      setIsSandbox,
      login,
      loginSchoolPic,
      switchSandboxRole,
      logout,
    }),
    [
      effectiveSessionToken,
      currentUser,
      sessionToken,
      effectiveIsSandbox,
      setIsSandbox,
      login,
      loginSchoolPic,
      switchSandboxRole,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function OfflineAuthProvider({ children }: { children: ReactNode }) {
  const [isSandbox, setIsSandbox] = useState(false)

  const unavailable = async (): Promise<never> => {
    throw new Error(
      'VITE_CONVEX_URL belum diisi. Jalankan `bunx convex dev` untuk mengaktifkan autentikasi.',
    )
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      isConvexReady: false,
      sessionToken: null,
      user: null,
      isLoadingUser: false,
      isSandbox,
      setIsSandbox,
      login: unavailable,
      loginSchoolPic: unavailable,
      switchSandboxRole: unavailable,
      logout: async () => {},
    }),
    [isSandbox],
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
