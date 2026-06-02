# Heartbeat Scheduler + Linear Integration Design

**Date:** 2026-06-02  
**Status:** Approved

## Overview

Overwatch gains a heartbeat scheduler and Linear issue tracker integration. Agents can be configured with a cron schedule. When a heartbeat fires, overwatch fetches all open Linear issues, writes them to a context file in the agent's workdir, and starts the agent. The agent reads the issues, picks one up, and updates Linear itself — overwatch does not write back to Linear.

---

## Architecture

Three new capabilities:

1. **Linear workspace connection** — one API key + team ID stored in the DB. Used by all agents. Overwatch calls Linear's API to fetch all open issues when a heartbeat fires.

2. **Heartbeat scheduler** — `node-cron` runs inside the existing Express server process. Each agent optionally has a cron schedule string. When the schedule fires, the runner fetches issues, writes `HEARTBEAT.md`, and starts the agent session (identical to clicking Start in the UI).

3. **Context file (`HEARTBEAT.md`)** — written to the agent's `workdir` before each heartbeat-triggered start. Contains all open Linear issues. The agent reads this naturally as part of its working context.

---

## Database Schema

Three schema changes, covered by one new Drizzle migration:

```typescript
// New table
linear_config {
  id: text primaryKey  // always 'default' (one row)
  apiKey: text         // Linear personal API key
  teamId: text         // Linear team ID
  createdAt: timestamp
}

// New column on agents
agents.heartbeatSchedule: text nullable  // cron expression, null = no schedule

// New column on sessions
sessions.triggeredBy: text default 'manual'  // 'manual' | 'heartbeat'
```

---

## HEARTBEAT.md Format

Written to `{agent.workdir}/HEARTBEAT.md` before each heartbeat-triggered session:

```markdown
# Heartbeat — 2026-06-02 18:00 UTC

## Open Issues

### [PROJ-123] Fix authentication bug
**Status:** Todo  
**URL:** https://linear.app/team/PROJ/issue/PROJ-123  
**Description:** Users are getting logged out after 5 minutes...

### [PROJ-124] Add pagination to agent list
**Status:** In Progress  
**URL:** https://linear.app/team/PROJ/issue/PROJ-124  
**Description:** The agent list has no pagination...
```

The agent picks an issue, works on it, and updates Linear status itself. Overwatch does not write to Linear after delivering this file.

---

## Backend

### New Files

**`src/server/linear/client.ts`**  
Single exported function: `fetchIssues(apiKey, teamId): Promise<LinearIssue[]>`  
Calls `https://api.linear.app/graphql` with a query for all issues in the team where state type is not `completed` or `cancelled`. Returns `{ id, identifier, title, description, status, url }[]`.

**`src/server/heartbeat/scheduler.ts`**  
Manages `node-cron` jobs keyed by `agentId`. Exports:
- `initScheduler(ctx)` — loads all agents with a `heartbeatSchedule` from the DB and schedules them
- `scheduleAgent(ctx, agent)` — creates/replaces the cron job for an agent
- `unscheduleAgent(agentId)` — removes the cron job for an agent

**`src/server/heartbeat/runner.ts`**  
The actual heartbeat logic. Called by the scheduler and by the "Run now" API endpoint:
1. Fetch `linear_config` from DB. If none, skip (log warning).
2. Call `fetchIssues(apiKey, teamId)`.
3. Write `HEARTBEAT.md` to `agent.workdir` (overwrite if it exists).
4. Call `ctx.adapters.start(agentId, adapterType, config)` with `triggeredBy: 'heartbeat'`, inserting a session row exactly as the `POST /:id/start` route does.

### Modified Files

**`src/server/index.ts`**  
- Calls `initScheduler(ctx)` after server starts.
- Mounts two new route groups: `/api/linear` and `/api/heartbeat`.

**`src/server/routes/agents.ts`**  
- `PATCH /:id` also accepts and persists `heartbeatSchedule`. Calls `scheduleAgent` or `unscheduleAgent` on change.
- `POST /:id/start` accepts optional `triggeredBy` param (defaults to `'manual'`).

**`src/server/routes/sessions.ts`**  
- `GET /` and `GET /:id` include `triggeredBy` field in response.

### New Route Files

**`src/server/routes/linear.ts`**  
- `GET /config` — returns `{ teamId }` (never returns the API key)
- `POST /config` — saves `{ apiKey, teamId }` to `linear_config` table
- `GET /issues` — fetches live issues from Linear using stored config (used by UI to test connection)

**`src/server/routes/heartbeat.ts`**  
- `POST /agents/:id/run` — immediately triggers a heartbeat run for an agent (the "Run now" button)

---

## Frontend

### Settings Page

Add a **Linear** section with:
- API key input (type password, masked)
- Team ID input
- "Test Connection" button — calls `GET /api/linear/issues`, shows team name on success or error message on failure
- Save button — calls `POST /api/linear/config`

### Agent Config Tab (`AgentConfigPanel`)

Add a **Heartbeat** section below the existing name/adapter/workdir fields:
- Cron schedule text input (e.g. `0 */30 * * * *`)
- Human-readable preview beneath the input (e.g. "every 30 minutes") — computed client-side from the cron string
- Enable/disable toggle (clears or restores the schedule)
- "Run now" button — calls `POST /api/heartbeat/agents/:id/run`

### Sessions Tab (`SessionList`)

Each session row gains a trigger label — `manual` or `heartbeat` — shown as a small badge after the status badge.

### API Client (`api.ts`)

New entries:
```typescript
api.linear = {
  getConfig(): Promise<{ teamId: string } | null>
  saveConfig(data: { apiKey: string; teamId: string }): Promise<void>
  testIssues(): Promise<LinearIssue[]>
}

api.heartbeat = {
  runNow(agentId: string): Promise<{ sessionId: string }>
}
```

New type:
```typescript
interface LinearIssue {
  id: string
  identifier: string
  title: string
  description: string | null
  status: string
  url: string
}
```

---

## Dependencies

One new npm package: `node-cron` (+ `@types/node-cron`)

No new packages for Linear — the GraphQL query uses native `fetch`.

---

## Out of Scope

- Webhook-based triggering (issue creation/assignment does not spawn agents)
- Overwatch posting comments back to Linear
- GitHub Issues and Jira integration (designed for future adapters via the same `linear/client.ts` pattern)
- Per-agent Linear API keys (one workspace-level key)
- Issue filtering / assignment-based routing (all open issues passed to every agent)
