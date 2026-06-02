import { Router } from 'express'
import { randomUUID } from 'crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { agents, sessions } from '../../db/schema.js'
import type { AppContext } from '../context.js'

const CreateAgentSchema = z.object({
  name: z.string().min(1),
  adapter: z.string().min(1),
  workdir: z.string().min(1),
})

const UpdateAgentSchema = z.object({
  name: z.string().min(1).optional(),
  adapter: z.string().min(1).optional(),
  workdir: z.string().min(1).optional(),
}).refine(data => Object.keys(data).length > 0, { message: 'At least one field required' })

export function agentsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (_req, res) => {
    const rows = ctx.db.select().from(agents).all()
    res.json(rows)
  })

  router.get('/:id', async (req, res) => {
    const row = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!row) return res.status(404).json({ error: 'Agent not found' })
    res.json(row)
  })

  router.post('/', async (req, res) => {
    const parsed = CreateAgentSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
    const now = new Date()
    const agent = { id: randomUUID(), ...parsed.data, status: 'idle' as const, createdAt: now, updatedAt: now }
    ctx.db.insert(agents).values(agent).run()
    res.status(201).json(agent)
  })

  router.delete('/:id', async (req, res) => {
    ctx.db.delete(agents).where(eq(agents.id, req.params.id)).run()
    res.status(204).send()
  })

  router.patch('/:id', async (req, res) => {
    const parsed = UpdateAgentSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
    const existing = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!existing) return res.status(404).json({ error: 'Agent not found' })
    ctx.db.update(agents)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(agents.id, req.params.id))
      .run()
    const updated = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    res.json(updated)
  })

  router.post('/:id/start', async (req, res) => {
    const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    const sessionId = randomUUID()
    const now = new Date()
    try {
      await ctx.adapters.start(agent.id, agent.adapter, {
        agentId: agent.id,
        sessionId,
        workdir: agent.workdir,
        onClose: (code) => {
          const finalStatus = code === 0 ? 'stopped' : 'error'
          ctx.db.update(agents).set({ status: finalStatus, updatedAt: new Date() }).where(eq(agents.id, agent.id)).run()
          ctx.db.update(sessions).set({ status: code === 0 ? 'completed' : 'failed', endedAt: new Date() }).where(eq(sessions.id, sessionId)).run()
          ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: finalStatus })
          ctx.broadcast({ type: 'agent:session-ended', agentId: agent.id, sessionId, exitCode: code ?? null })
        },
      })
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start agent' })
    }
    ctx.db.insert(sessions).values({ id: sessionId, agentId: agent.id, startedAt: now }).run()
    ctx.db.update(agents).set({ status: 'running', updatedAt: now }).where(eq(agents.id, agent.id)).run()
    ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'running' })
    ctx.broadcast({ type: 'agent:session-started', agentId: agent.id, sessionId })
    res.json({ sessionId })
  })

  router.post('/:id/stop', async (req, res) => {
    const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    try {
      await ctx.adapters.stop(agent.id)
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to stop agent' })
    }
    const now = new Date()
    ctx.db.update(agents).set({ status: 'stopped', updatedAt: now }).where(eq(agents.id, agent.id)).run()
    ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'stopped' })
    res.status(204).send()
  })

  return router
}
