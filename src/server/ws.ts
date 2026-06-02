import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'http'
import type { AppContext } from './context.js'

type WsEvent =
  | { type: 'agent:status'; agentId: string; status: string }
  | { type: 'agent:log'; agentId: string; level: string; message: string; timestamp: string }

export function setupWebSocket(server: Server, ctx: AppContext): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' })

  function broadcast(event: WsEvent) {
    const payload = JSON.stringify(event)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload)
    }
  }

  // Forward all adapter log entries to connected UI clients
  ctx.adapters.onLog((agentId, entry) => {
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
