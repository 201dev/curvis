import { lazy, Suspense, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { ConvexProvider } from 'convex/react'
import { AuthProvider } from '@/app/auth'
import { convexClient } from '@/lib/convex'

const Toaster = lazy(() => import('sonner').then((m) => ({ default: m.Toaster })))

export function AppProviders({ children }: { children: ReactNode }) {
  const content = (
    <AuthProvider>
      {children}
      <Suspense fallback={null}>
        <Toaster
          closeButton
          position="top-right"
          toastOptions={{
            classNames: {
              toast: 'curvis-toast',
              title: 'curvis-toast-title',
              description: 'curvis-toast-desc',
              closeButton: 'curvis-toast-close',
              success: 'curvis-toast-success',
              error: 'curvis-toast-error',
              warning: 'curvis-toast-warning',
              info: 'curvis-toast-info',
            },
          }}
          icons={{
            success: (
              <span className="curvis-toast-icon curvis-toast-icon-success" aria-hidden="true">
                <CheckCircle2 className="size-[18px]" strokeWidth={2.4} />
              </span>
            ),
            error: (
              <span className="curvis-toast-icon curvis-toast-icon-error" aria-hidden="true">
                <AlertTriangle className="size-[18px]" strokeWidth={2.2} />
              </span>
            ),
            warning: (
              <span className="curvis-toast-icon curvis-toast-icon-warning" aria-hidden="true">
                <AlertTriangle className="size-[18px]" strokeWidth={2.2} />
              </span>
            ),
            info: (
              <span className="curvis-toast-icon curvis-toast-icon-info" aria-hidden="true">
                <Info className="size-[18px]" strokeWidth={2.2} />
              </span>
            ),
          }}
        />
      </Suspense>
    </AuthProvider>
  )

  return convexClient ? <ConvexProvider client={convexClient}>{content}</ConvexProvider> : content
}
