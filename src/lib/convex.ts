import { ConvexReactClient } from 'convex/react'

const convexUrl = import.meta.env.VITE_CONVEX_URL?.trim()

function createConvexClient(url: string | undefined): ConvexReactClient | null {
  if (!url) return null
  try {
    return new ConvexReactClient(url)
  } catch {
    return null
  }
}

export const convexClient = createConvexClient(convexUrl)
