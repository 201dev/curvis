import { ConvexReactClient } from 'convex/react'

const convexUrl = import.meta.env.VITE_CONVEX_URL?.trim()

export const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null
export const isConvexConfigured = Boolean(convexClient)
