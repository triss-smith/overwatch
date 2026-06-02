import express from 'express'
import { createServer } from 'http'
import { WebSocket } from 'ws'
import { toNodeHandler } from 'better-auth/node'
import { createContext } from './context.js'
import { createAuth } from './auth.js'
import { setupUiServing } from './ui-server.js'
import { agentsRouter } from './routes/agents.js'
import { sessionsRouter } from './routes/sessions.js'
import { logsRouter } from './routes/logs.js'
import { activityRouter } from './routes/activity.js'
import { linearRouter } from './routes/linear.js'
import { heartbeatRouter } from './routes/heartbeat.js'
import { setupWebSocket } from './ws.js'
import { initScheduler } from './heartbeat/scheduler.js'

export async function startServer() {
  const PORT = Number(process.env.PORT ?? 3100)
  const HOST = process.env.HOST ?? '127.0.0.1'
  const ctx = createContext()
  const auth = createAuth(ctx.db)
  const app = express()

  app.use(express.json())

  // Auth handler (better-auth handles its own routes under /api/auth)
  app.all('/api/auth/*path', toNodeHandler(auth))

  // API routes
  app.use('/api/agents', agentsRouter(ctx))
  app.use('/api/sessions', sessionsRouter(ctx))
  app.use('/api/logs', logsRouter(ctx))
  app.use('/api/activity', activityRouter(ctx))
  app.use('/api/linear', linearRouter(ctx))
  app.use('/api/heartbeat', heartbeatRouter(ctx))

  // UI (production only — dev uses Vite dev server directly)
  if (process.env.NODE_ENV !== 'development') {
    setupUiServing(app)
  }

  const httpServer = createServer(app)
  const wss = setupWebSocket(httpServer, ctx)

  // Wire broadcast to WebSocket clients
  ctx.broadcast = (event) => {
    const payload = JSON.stringify(event)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload)
    }
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`[overwatch] Server running at http://${HOST}:${PORT}`)
    initScheduler(ctx)
  })

  return httpServer
}

// Allow running directly: tsx src/server/index.ts
const _argv1 = process.argv[1]?.replace(/\\/g, '/')
if (_argv1?.endsWith('server/index.ts') || _argv1?.endsWith('overwatchai.cjs')) {
  startServer().catch(console.error)
}
