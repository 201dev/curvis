import { lazy, Suspense, type ReactNode } from 'react'
import { ConvexProvider } from 'convex/react'
import { AuthProvider } from '@/app/auth'
import { convexClient } from '@/lib/convex'
import '@/components/notifications.css'

const Toaster = lazy(() => import('sonner').then((m) => ({ default: m.Toaster })))

function NotificationIcon({ error = false }: { error?: boolean }) {
  return (
    <span className="notification-icon" aria-hidden="true">
      <img src={`/icons/notification-${error ? 'error' : 'success'}-bg.svg`} alt="" />
      {!error && <img src="/icons/notification-success-mark.svg" alt="" />}
      <img src={`/icons/notification-${error ? 'error-mark' : 'check'}.svg`} alt="" />
    </span>
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  const content = (
    <AuthProvider>
      {children}
      <Suspense fallback={null}>
        <Toaster
          closeButton
          position="top-right"
          mobileOffset={16}
          icons={{ success: <NotificationIcon />, error: <NotificationIcon error /> }}
          toastOptions={{ closeButtonAriaLabel: 'Tutup notifikasi' }}
        />
      </Suspense>
    </AuthProvider>
  )

  return convexClient ? <ConvexProvider client={convexClient}>{content}</ConvexProvider> : content
}
