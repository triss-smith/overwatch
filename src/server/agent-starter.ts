import { randomUUID } from 'crypto'
import { eq } from 'drizzle-orm'
import { agents, sessions } from '../db/schema.js'
import type { AppContext } from './context.js'

export async function startAgentSession(
  ctx: AppContext,
  agentId: string,
  triggeredBy: 'manual' | 'heartbeat' = 'manual'
): Promise<{ sessionId: string }> {
  const agent = ctx.db.select().from(agents).where(eq(agents.id, agentId)).get()
  if (!agent) throw new Error('Agent not found')

  const sessionId = randomUUID()
  const now = new Date()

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

  ctx.db.insert(sessions).values({ id: sessionId, agentId: agent.id, triggeredBy, startedAt: now }).run()
  ctx.db.update(agents).set({ status: 'running', updatedAt: now }).where(eq(agents.id, agent.id)).run()
  ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'running' })
  ctx.broadcast({ type: 'agent:session-started', agentId: agent.id, sessionId })

  return { sessionId }
}
