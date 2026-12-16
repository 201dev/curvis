import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

crons.interval(
  'purge expired sessions',
  { hours: 1 },
  internal.auth.purgeExpiredSessions,
  {},
)

crons.interval(
  'purge expired batch nonces',
  { hours: 1 },
  internal.batches.purgeExpiredNonces,
  {},
)

export default crons
