import { Router } from 'express'
import { desc, eq } from 'drizzle-orm'
import { sessions, agents } from '../../db/schema.js'
import type { AppContext } from '../context.js'

interface ActivityEvent {
  id: string
  type: 'session_started' | 'session_ended' | 'session_failed'
  agentId: string
  agentName: string
  sessionId: string
  timestamp: string
}

export function activityRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    try {
      const limit = Math.min(Math.max(1, Number(req.query.limit) || 100), 200)
      const rows = ctx.db
        .select({
          sessionId: sessions.id,
          agentId: sessions.agentId,
          agentName: agents.name,
          status: sessions.status,
          startedAt: sessions.startedAt,
          endedAt: sessions.endedAt,
        })
        .from(sessions)
        .innerJoin(agents, eq(sessions.agentId, agents.id))
        .orderBy(desc(sessions.startedAt))
        .limit(limit)
        .all()

      const events: ActivityEvent[] = rows.flatMap(row => {
        const evts: ActivityEvent[] = [{
          id: `${row.sessionId}-start`,
          type: 'session_started',
          agentId: row.agentId,
          agentName: row.agentName,
          sessionId: row.sessionId,
          timestamp: (row.startedAt as Date).toISOString(),
        }]
        if (row.endedAt) {
          evts.push({
            id: `${row.sessionId}-end`,
            type: row.status === 'failed' ? 'session_failed' : 'session_ended',
            agentId: row.agentId,
            agentName: row.agentName,
            sessionId: row.sessionId,
            timestamp: (row.endedAt as Date).toISOString(),
          })
        }
        return evts
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

      res.json(events)
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch activity' })
    }
  })

  return router
}
