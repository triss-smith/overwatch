import { describe, it, expect, vi, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents } from '../../db/schema.js'
import { AdapterManager } from '../../adapters/index.js'
import type { AppContext } from '../context.js'

const mockStop = vi.fn()
const mockTask = { stop: mockStop }

vi.mock('node-cron', () => ({
  validate: vi.fn((s: string) => s !== 'INVALID'),
  schedule: vi.fn(() => mockTask),
}))

vi.mock('./runner.js', () => ({
  runHeartbeat: vi.fn().mockResolvedValue({ sessionId: 'sid' }),
}))

function makeCtx(): AppContext {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
  `)
  const db = drizzle(sqlite) as unknown as import('../../db/index.js').Db
  return { db, adapters: new AdapterManager(), broadcast: vi.fn() }
}

describe('scheduler', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('scheduleAgent calls node-cron.schedule with the expression', async () => {
    const { scheduleAgent } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a1', '*/5 * * * *')
    expect(schedule).toHaveBeenCalledWith('*/5 * * * *', expect.any(Function))
  })

  it('scheduleAgent does not schedule invalid expression', async () => {
    const { scheduleAgent } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a1', 'INVALID')
    expect(schedule).not.toHaveBeenCalled()
  })

  it('unscheduleAgent stops the job', async () => {
    const { scheduleAgent, unscheduleAgent } = await import('./scheduler.js')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a2', '0 * * * *')
    unscheduleAgent('a2')
    expect(mockStop).toHaveBeenCalled()
  })

  it('initScheduler schedules agents that have a heartbeatSchedule', async () => {
    const { initScheduler } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({
      id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp',
      createdAt: now, updatedAt: now, heartbeatSchedule: '0 * * * *',
    }).run()
    ctx.db.insert(agents).values({
      id: 'a2', name: 'Agent 2', adapter: 'claude-local', workdir: '/tmp',
      createdAt: now, updatedAt: now,
    }).run()
    initScheduler(ctx)
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(schedule).toHaveBeenCalledWith('0 * * * *', expect.any(Function))
  })
})
