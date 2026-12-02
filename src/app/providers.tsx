import type { ReactNode } from 'react'
import { ConvexProvider } from 'convex/react'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/app/auth'
import { convexClient } from '@/lib/convex'

export function AppProviders({ children }: { children: ReactNode }) {
  const content = (
    <AuthProvider>
      {children}
      <Toaster richColors closeButton position="top-right" />
    </AuthProvider>
  )

  return convexClient ? <ConvexProvider client={convexClient}>{content}</ConvexProvider> : content
}
