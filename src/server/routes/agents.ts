import { Router } from 'express'
import { randomUUID } from 'crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { agents } from '../../db/schema.js'
import type { AppContext } from '../context.js'
import { startAgentSession } from '../agent-starter.js'
import { scheduleAgent, unscheduleAgent } from '../heartbeat/scheduler.js'

const CreateAgentSchema = z.object({
  name: z.string().min(1),
  adapter: z.string().min(1),
  workdir: z.string().min(1),
})

const UpdateAgentSchema = z.object({
  name: z.string().min(1).optional(),
  adapter: z.string().min(1).optional(),
  workdir: z.string().min(1).optional(),
  heartbeatSchedule: z.string().nullable().optional(),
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
    if ('heartbeatSchedule' in parsed.data) {
      if (parsed.data.heartbeatSchedule) {
        scheduleAgent(ctx, req.params.id, parsed.data.heartbeatSchedule)
      } else {
        unscheduleAgent(req.params.id)
      }
    }
    const updated = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    res.json(updated)
  })

  router.post('/:id/start', async (req, res) => {
    const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    try {
      const result = await startAgentSession(ctx, req.params.id, 'manual')
      res.json(result)
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start agent' })
    }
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
