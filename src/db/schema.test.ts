import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents, sessions, logs } from './schema.js'
import { eq } from 'drizzle-orm'

function makeTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
      status TEXT NOT NULL DEFAULT 'running', triggered_by TEXT NOT NULL DEFAULT 'manual',
      started_at INTEGER NOT NULL, ended_at INTEGER
    );
    CREATE TABLE logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      level TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL, timestamp INTEGER NOT NULL
    );
  `)
  return drizzle(sqlite)
}

const NOW = new Date()

describe('database schema', () => {
  it('inserts and retrieves an agent', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'Test', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    const rows = db.select().from(agents).where(eq(agents.id, 'a1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('Test')
    expect(rows[0].status).toBe('idle')
  })

  it('inserts a session linked to an agent', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'A', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    db.insert(sessions).values({ id: 's1', agentId: 'a1', startedAt: NOW }).run()
    const rows = db.select().from(sessions).where(eq(sessions.agentId, 'a1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('running')
  })

  it('inserts log entries linked to a session', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'A', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    db.insert(sessions).values({ id: 's1', agentId: 'a1', startedAt: NOW }).run()
    db.insert(logs).values({ sessionId: 's1', message: 'hello world', timestamp: NOW }).run()
    const rows = db.select().from(logs).where(eq(logs.sessionId, 's1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].message).toBe('hello world')
    expect(rows[0].level).toBe('info')
  })

  it('enforces foreign key constraints', () => {
    const db = makeTestDb()
    expect(() => {
      db.insert(sessions).values({ id: 's1', agentId: 'nonexistent', startedAt: NOW }).run()
    }).toThrow()
  })
})
