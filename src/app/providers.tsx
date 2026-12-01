import type { ReactNode } from 'react'
import { ConvexProvider } from 'convex/react'
import { Toaster } from 'sonner'
import { convexClient } from '@/lib/convex'

export function AppProviders({ children }: { children: ReactNode }) {
  const content = (
    <>
      {children}
      <Toaster richColors closeButton position="top-right" />
    </>
  )

  return convexClient ? <ConvexProvider client={convexClient}>{content}</ConvexProvider> : content
}
