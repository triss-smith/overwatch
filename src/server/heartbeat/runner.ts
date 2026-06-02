import { writeFileSync } from 'fs'
import { join } from 'path'
import { eq } from 'drizzle-orm'
import { agents, linearConfig } from '../../db/schema.js'
import { fetchLinearIssues, type LinearIssue } from '../linear/client.js'
import { startAgentSession } from '../agent-starter.js'
import type { AppContext } from '../context.js'

function formatHeartbeatMd(issues: LinearIssue[]): string {
  const ts = new Date().toUTCString().slice(0, 22) + ' UTC'
  if (issues.length === 0) {
    return `# Heartbeat — ${ts}\n\nNo open issues found.\n`
  }
  const sections = issues.map(issue => {
    const desc = issue.description?.trim()
      ? `\n**Description:** ${issue.description.trim()}\n`
      : ''
    return `### [${issue.identifier}] ${issue.title}\n**Status:** ${issue.status}  \n**URL:** ${issue.url}${desc}`
  }).join('\n\n')
  return `# Heartbeat — ${ts}\n\n## Open Issues\n\n${sections}\n`
}

export async function runHeartbeat(ctx: AppContext, agentId: string): Promise<{ sessionId: string }> {
  const agent = ctx.db.select().from(agents).where(eq(agents.id, agentId)).get()
  if (!agent) throw new Error(`Agent ${agentId} not found`)

  const config = ctx.db.select().from(linearConfig).where(eq(linearConfig.id, 'default')).get()
  if (config) {
    try {
      const issues = await fetchLinearIssues(config.apiKey, config.teamId)
      writeFileSync(join(agent.workdir, 'HEARTBEAT.md'), formatHeartbeatMd(issues))
    } catch (err) {
      console.warn('[heartbeat] Failed to fetch Linear issues:', err instanceof Error ? err.message : err)
    }
  }

  return startAgentSession(ctx, agentId, 'heartbeat')
}
