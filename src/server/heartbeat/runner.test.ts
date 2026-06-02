import { describe, it, expect, vi, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { eq } from 'drizzle-orm'
import { agents, sessions, linearConfig } from '../../db/schema.js'
import { AdapterManager } from '../../adapters/index.js'
import type { AppContext } from '../context.js'

vi.mock('../linear/client.js', () => ({
  fetchLinearIssues: vi.fn().mockResolvedValue([]),
}))

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>()
  return { ...actual, writeFileSync: vi.fn() }
})

function makeCtx(): AppContext {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
      status TEXT NOT NULL DEFAULT 'running', triggered_by TEXT NOT NULL DEFAULT 'manual',
      started_at INTEGER NOT NULL, ended_at INTEGER
    );
    CREATE TABLE linear_config (
      id TEXT PRIMARY KEY, api_key TEXT NOT NULL, team_id TEXT NOT NULL, created_at INTEGER NOT NULL
    );
  `)
  const db = drizzle(sqlite) as unknown as import('../../db/index.js').Db
  const adapters = new AdapterManager()
  adapters.register('claude-local', () => ({
    name: 'claude-local', async start() {}, async stop() {},
    status() { return 'running' as const }, onLog() {},
  }))
  return { db, adapters, broadcast: vi.fn() }
}

describe('runHeartbeat', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('starts agent session with triggeredBy = heartbeat', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const result = await runHeartbeat(ctx, 'a1')
    expect(result.sessionId).toBeTruthy()
    const session = ctx.db.select().from(sessions).where(eq(sessions.id, result.sessionId)).get()
    expect(session?.triggeredBy).toBe('heartbeat')
  })

  it('throws when agent does not exist', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const ctx = makeCtx()
    await expect(runHeartbeat(ctx, 'ghost')).rejects.toThrow('Agent ghost not found')
  })

  it('writes HEARTBEAT.md to workdir when Linear is configured', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const { fetchLinearIssues } = await import('../linear/client.js')
    const { writeFileSync } = await import('fs')
    vi.mocked(fetchLinearIssues).mockResolvedValueOnce([{
      id: '1', identifier: 'PROJ-1', title: 'Fix login', description: null, status: 'Todo',
      url: 'https://linear.app/test',
    }])
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    ctx.db.insert(linearConfig).values({ id: 'default', apiKey: 'key', teamId: 'team1', createdAt: now }).run()
    await runHeartbeat(ctx, 'a1')
    expect(writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining('HEARTBEAT.md'),
      expect.stringContaining('PROJ-1')
    )
  })

  it('starts agent even when Linear fetch fails', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const { fetchLinearIssues } = await import('../linear/client.js')
    vi.mocked(fetchLinearIssues).mockRejectedValueOnce(new Error('Network error'))
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    ctx.db.insert(linearConfig).values({ id: 'default', apiKey: 'key', teamId: 'team1', createdAt: now }).run()
    const result = await runHeartbeat(ctx, 'a1')
    expect(result.sessionId).toBeTruthy()
  })
})
