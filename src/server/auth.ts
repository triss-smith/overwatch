import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { Db } from '../db/index.js'

export function createAuth(db: Db) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'sqlite' }),
    secret: process.env.BETTER_AUTH_SECRET ?? 'dev-secret-change-me',
    emailAndPassword: { enabled: true },
  })
}
