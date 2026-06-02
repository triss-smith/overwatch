import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { homedir } from 'os'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'

export function resolveDbPath(): string {
  if (process.env.OVERWATCH_DB_PATH) return process.env.OVERWATCH_DB_PATH
  const home = process.env.OVERWATCH_HOME ?? join(homedir(), '.overwatch')
  return join(home, 'overwatch.db')
}

export function createDb(dbPath?: string) {
  const resolvedPath = dbPath ?? resolveDbPath()
  const dir = dirname(resolvedPath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const sqlite = new Database(resolvedPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  return drizzle(sqlite, { schema })
}

export type Db = ReturnType<typeof createDb>
