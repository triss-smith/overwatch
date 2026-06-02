import * as nodeCron from 'node-cron'
import { agents } from '../../db/schema.js'
import { runHeartbeat } from './runner.js'
import type { AppContext } from '../context.js'

const jobs = new Map<string, nodeCron.ScheduledTask>()

export function scheduleAgent(ctx: AppContext, agentId: string, schedule: string): void {
  unscheduleAgent(agentId)
  if (!nodeCron.validate(schedule)) {
    console.warn(`[scheduler] Invalid cron for agent ${agentId}: ${schedule}`)
    return
  }
  const job = nodeCron.schedule(schedule, async () => {
    try {
      await runHeartbeat(ctx, agentId)
    } catch (err) {
      console.error(`[scheduler] Heartbeat failed for agent ${agentId}:`, err instanceof Error ? err.message : err)
    }
  })
  jobs.set(agentId, job)
  console.log(`[scheduler] Scheduled agent ${agentId}: ${schedule}`)
}

export function unscheduleAgent(agentId: string): void {
  const existing = jobs.get(agentId)
  if (existing) {
    existing.stop()
    jobs.delete(agentId)
  }
}

export function initScheduler(ctx: AppContext): void {
  const rows = ctx.db.select().from(agents).all()
  let count = 0
  for (const agent of rows) {
    if (agent.heartbeatSchedule) {
      scheduleAgent(ctx, agent.id, agent.heartbeatSchedule)
      count++
    }
  }
  console.log(`[scheduler] Initialized — ${count} agent(s) scheduled`)
}
