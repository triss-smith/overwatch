import { WebSocketServer } from 'ws'
import type { Server } from 'http'
import type { AppContext } from './context.js'
export function setupWebSocket(server: Server, _ctx: AppContext): WebSocketServer {
  return new WebSocketServer({ server, path: '/ws' })
}
