import { createContext, useContext } from 'react'
import { ConvexError } from 'convex/values'
import type { Id } from '../../convex/_generated/dataModel'

export type UserRole = 'sppg_operator' | 'school_pic' | 'regulator_auditor'

export const ROLE_LABELS: Record<UserRole, string> = {
  sppg_operator: 'Operator SPPG',
  school_pic: 'PIC Sekolah',
  regulator_auditor: 'Regulator / Pengawas',
}

export function formatRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role]
}

export type SafeUser = {
  userId: Id<'users'>
  email: string
  role: UserRole
  entityCode: string
  kitchenId?: Id<'sppgKitchens'>
  kitchenName?: string
  schoolId?: Id<'schools'>
  schoolName?: string
  isSandbox: boolean
}

export type ParsedConvexError = {
  code: string
  status?: number
  message: string
}

export type AuthContextValue = {
  isConvexReady: boolean
  sessionToken: string | null
  user: SafeUser | null
  isLoadingUser: boolean
  isSandbox: boolean
  setIsSandbox: (next: boolean) => void
  login: (input: {
    email: string
    password: string
    expectedRole?: UserRole
  }) => Promise<SafeUser>
  loginSchoolPic: (input: { schoolId: Id<'schools'>; pin: string }) => Promise<SafeUser>
  switchSandboxRole: (input: {
    role: UserRole
    kitchenId?: Id<'sppgKitchens'>
    schoolId?: Id<'schools'>
  }) => Promise<SafeUser>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

const RAW_TECHNICAL_ERROR_PATTERN =
  /Server Error|Uncaught|ConvexError|Request ID:|Called by client|VITE_CONVEX_URL/i

function sanitizeErrorMessage(message: string, fallback: string): string {
  const cleaned = message.replace(/^\[[A-Z0-9_]+\]\s*/, '').trim()
  if (!cleaned || RAW_TECHNICAL_ERROR_PATTERN.test(cleaned)) {
    return fallback
  }
  return cleaned
}

export function extractConvexError(
  error: unknown,
  fallback = 'Terjadi kesalahan pada server.',
): ParsedConvexError {
  if (error instanceof ConvexError) {
    const raw = error.data
    let data: unknown = raw
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw)
      } catch {
        return { code: 'SERVER_ERROR', message: sanitizeErrorMessage(raw, fallback) }
      }
    }
    if (data && typeof data === 'object') {
      const obj = data as { code?: unknown; status?: unknown; message?: unknown }
      const rawMessage = typeof obj.message === 'string' ? obj.message : fallback
      return {
        code: typeof obj.code === 'string' ? obj.code : 'SERVER_ERROR',
        status: typeof obj.status === 'number' ? obj.status : undefined,
        message: sanitizeErrorMessage(rawMessage, fallback),
      }
    }
  }
  if (error instanceof Error && error.message) {
    return { code: 'CLIENT_ERROR', message: sanitizeErrorMessage(error.message, fallback) }
  }
  return { code: 'UNKNOWN_ERROR', message: fallback }
}

export function getConvexErrorMessage(
  error: unknown,
  fallback = 'Terjadi kesalahan pada server.',
): string {
  return extractConvexError(error, fallback).message
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
