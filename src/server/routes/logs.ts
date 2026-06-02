import { Router } from 'express'
import { eq, desc } from 'drizzle-orm'
import { logs } from '../../db/schema.js'
import type { AppContext } from '../context.js'

export function logsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    const { sessionId } = req.query
    const rows = sessionId
      ? ctx.db.select().from(logs).where(eq(logs.sessionId, String(sessionId))).orderBy(desc(logs.id)).limit(200).all()
      : ctx.db.select().from(logs).orderBy(desc(logs.id)).limit(200).all()
    res.json(rows)
  })

  return router
}
