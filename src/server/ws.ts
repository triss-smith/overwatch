import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'http'
import type { AppContext } from './context.js'
import { eq, and, desc } from 'drizzle-orm'
import { logs, sessions } from '../db/schema.js'

type WsEvent =
  | { type: 'agent:status'; agentId: string; status: string }
  | { type: 'agent:log'; agentId: string; level: string; message: string; timestamp: string }
  | { type: 'agent:session-started'; agentId: string; sessionId: string }
  | { type: 'agent:session-ended'; agentId: string; sessionId: string; exitCode: number | null }

export function setupWebSocket(server: Server, ctx: AppContext): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' })

  function broadcast(event: WsEvent) {
    const payload = JSON.stringify(event)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload)
    }
  }

  // Forward all adapter log entries to connected UI clients AND persist to DB
  ctx.adapters.onLog((agentId, entry) => {
    // Find the active session for this agent
    const session = ctx.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.agentId, agentId), eq(sessions.status, 'running')))
      .orderBy(desc(sessions.startedAt))
      .limit(1)
      .get()

    if (session) {
      ctx.db.insert(logs).values({
        sessionId: session.id,
        level: entry.level,
        message: entry.message,
        timestamp: entry.timestamp,
      }).run()
    }

    broadcast({
      type: 'agent:log',
      agentId,
      level: entry.level,
      message: entry.message,
      timestamp: entry.timestamp.toISOString(),
    })
  })

  wss.on('connection', (ws) => {
    ws.on('error', console.error)
  })

  return wss
}
