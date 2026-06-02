import { describe, it, expect, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents } from '../../db/schema.js'
import { agentsRouter } from './agents.js'
import type { AppContext } from '../context.js'
import { AdapterManager } from '../../adapters/index.js'

function makeTestContext(): AppContext {
  const sqlite = new Database(':memory:')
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
  `)
  const db = drizzle(sqlite) as unknown as import('../../db/index.js').Db
  const adapters = new AdapterManager()
  return { db, adapters, broadcast: vi.fn() }
}

function makeApp(ctx: AppContext) {
  const app = express()
  app.use(express.json())
  app.use('/api/agents', agentsRouter(ctx))
  return app
}

describe('GET /api/agents', () => {
  it('returns empty array when no agents exist', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).get('/api/agents')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  it('returns agents after creation', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'My Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).get('/api/agents')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(1)
    expect(res.body[0].name).toBe('My Agent')
  })
})

describe('POST /api/agents', () => {
  it('creates an agent and returns 201', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx))
      .post('/api/agents')
      .send({ name: 'New Agent', adapter: 'claude-local', workdir: '/tmp' })
    expect(res.status).toBe(201)
    expect(res.body.name).toBe('New Agent')
    expect(res.body.id).toBeTruthy()
  })

  it('returns 400 when required fields are missing', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).post('/api/agents').send({ name: 'Missing fields' })
    expect(res.status).toBe(400)
  })
})

describe('POST /api/agents/:id/start', () => {
  it('starts an agent and returns sessionId', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    // Register a mock adapter so start() doesn't try to spawn the real claude CLI
    ctx.adapters.register('claude-local', () => ({
      name: 'claude-local',
      async start() {},
      async stop() {},
      status() { return 'running' as const },
      onLog() {},
    }))
    const res = await request(makeApp(ctx)).post('/api/agents/a1/start')
    expect(res.status).toBe(200)
    expect(res.body.sessionId).toBeTruthy()
  })

  it('returns 404 for nonexistent agent', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).post('/api/agents/nonexistent/start')
    expect(res.status).toBe(404)
  })

  it('returns 500 if adapter start fails', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'bad-adapter', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    // 'bad-adapter' is not registered, so start() throws
    const res = await request(makeApp(ctx)).post('/api/agents/a1/start')
    expect(res.status).toBe(500)
  })
})

describe('PATCH /api/agents/:id', () => {
  it('updates agent name and returns updated agent', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Old Name', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).patch('/api/agents/a1').send({ name: 'New Name' })
    expect(res.status).toBe(200)
    expect(res.body.name).toBe('New Name')
    expect(res.body.adapter).toBe('claude-local')
  })

  it('returns 404 for nonexistent agent', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).patch('/api/agents/nonexistent').send({ name: 'X' })
    expect(res.status).toBe(404)
  })

  it('returns 400 for invalid payload', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).patch('/api/agents/a1').send({ name: '' })
    expect(res.status).toBe(400)
  })

  it('returns 400 for empty body', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).patch('/api/agents/a1').send({})
    expect(res.status).toBe(400)
  })
})
