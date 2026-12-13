import { lazy, Suspense, type ReactNode } from 'react'
import { ConvexProvider } from 'convex/react'
import { AuthProvider } from '@/app/auth'
import { convexClient } from '@/lib/convex'

const Toaster = lazy(() => import('sonner').then((m) => ({ default: m.Toaster })))

export function AppProviders({ children }: { children: ReactNode }) {
  const content = (
    <AuthProvider>
      {children}
      <Suspense fallback={null}>
        <Toaster richColors closeButton position="top-right" />
      </Suspense>
    </AuthProvider>
  )

  return convexClient ? <ConvexProvider client={convexClient}>{content}</ConvexProvider> : content
}
