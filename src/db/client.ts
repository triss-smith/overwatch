declare const __dirname: string | undefined

import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { homedir } from 'os'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import * as schema from './schema.js'

export function resolveDbPath(): string {
  if (process.env.OVERWATCH_DB_PATH) return process.env.OVERWATCH_DB_PATH
  const home = process.env.OVERWATCH_HOME ?? join(homedir(), '.overwatch')
  return join(home, 'overwatch.db')
}

export function resolveMigrationsPath(): string {
  // In the CJS bundle, __dirname is dist/ — migrations are copied alongside
  // In dev (tsx), migrations are in src/db/migrations/
  const candidates = [
    join(process.cwd(), 'src', 'db', 'migrations'), // dev
  ]
  // Check if running in CJS bundle context
  if (typeof __dirname !== 'undefined') {
    candidates.unshift(join(__dirname, 'migrations')) // production bundle
  }
  return candidates.find(existsSync) ?? candidates[candidates.length - 1]
}

export function createDb(dbPath?: string) {
  const resolvedPath = dbPath ?? resolveDbPath()
  const dir = dirname(resolvedPath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const sqlite = new Database(resolvedPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema })
  // Run pending migrations on every startup (idempotent)
  const migrationsFolder = resolveMigrationsPath()
  if (existsSync(migrationsFolder)) {
    migrate(db, { migrationsFolder })
  }
  return db
}

export type Db = ReturnType<typeof createDb>
