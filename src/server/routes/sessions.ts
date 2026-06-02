import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { sessions } from '../../db/schema.js'
import type { AppContext } from '../context.js'

export function sessionsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    const { agentId } = req.query
    const rows = agentId
      ? ctx.db.select().from(sessions).where(eq(sessions.agentId, String(agentId))).all()
      : ctx.db.select().from(sessions).all()
    res.json(rows)
  })

  router.get('/:id', async (req, res) => {
    const row = ctx.db.select().from(sessions).where(eq(sessions.id, req.params.id)).get()
    if (!row) return res.status(404).json({ error: 'Session not found' })
    res.json(row)
  })

  return router
}
