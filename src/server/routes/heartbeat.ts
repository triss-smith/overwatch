import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { agents } from '../../db/schema.js'
import { runHeartbeat } from '../heartbeat/runner.js'
import type { AppContext } from '../context.js'

export function heartbeatRouter(ctx: AppContext) {
  const router = Router()

  router.post('/agents/:id/run', async (req, res) => {
    const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    try {
      const result = await runHeartbeat(ctx, req.params.id)
      res.json(result)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Heartbeat failed' })
    }
  })

  return router
}
