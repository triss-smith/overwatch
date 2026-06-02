import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { linearConfig } from '../../db/schema.js'
import { fetchLinearIssues } from '../linear/client.js'
import type { AppContext } from '../context.js'

const ConfigSchema = z.object({
  apiKey: z.string().min(1).optional(),  // optional when updating (keeps existing key)
  teamId: z.string().min(1),
})

export function linearRouter(ctx: AppContext) {
  const router = Router()

  router.get('/config', async (_req, res) => {
    const config = ctx.db.select().from(linearConfig).where(eq(linearConfig.id, 'default')).get()
    if (!config) return res.json(null)
    res.json({ teamId: config.teamId })
  })

  router.post('/config', async (req, res) => {
    const parsed = ConfigSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
    const { apiKey, teamId } = parsed.data
    const existing = ctx.db.select().from(linearConfig).where(eq(linearConfig.id, 'default')).get()
    const finalApiKey = apiKey ?? existing?.apiKey
    if (!finalApiKey) return res.status(400).json({ error: 'apiKey required for first-time setup' })
    if (existing) {
      ctx.db.update(linearConfig).set({ apiKey: finalApiKey, teamId }).where(eq(linearConfig.id, 'default')).run()
    } else {
      ctx.db.insert(linearConfig).values({ id: 'default', apiKey: finalApiKey, teamId, createdAt: new Date() }).run()
    }
    res.json({ ok: true })
  })

  router.get('/issues', async (_req, res) => {
    const config = ctx.db.select().from(linearConfig).where(eq(linearConfig.id, 'default')).get()
    if (!config) return res.status(400).json({ error: 'No Linear configuration found. Save API key and team ID in Settings first.' })
    try {
      const issues = await fetchLinearIssues(config.apiKey, config.teamId)
      res.json(issues)
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch issues from Linear' })
    }
  })

  return router
}
