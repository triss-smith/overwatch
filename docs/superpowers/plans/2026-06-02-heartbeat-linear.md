# Heartbeat Scheduler + Linear Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-agent cron heartbeat scheduler that queries all open Linear issues, writes them to a `HEARTBEAT.md` context file, and starts the agent — plus a Linear config section in Settings and heartbeat config in the agent Config tab.

**Architecture:** `node-cron` runs inside the Express server process. A shared `startAgentSession` helper is extracted from agents.ts so both the existing start route and the heartbeat runner use the same logic. The heartbeat runner writes `HEARTBEAT.md` before starting the agent. A `linear_config` table holds the workspace API key. Sessions gain a `triggeredBy` column so the UI can label manual vs heartbeat runs.

**Tech Stack:** node-cron, Linear GraphQL API (native fetch), Drizzle ORM, React Query, TypeScript

---

## File Map

**New backend files:**
- `src/server/linear/client.ts` — `fetchLinearIssues(apiKey, teamId)` using Linear GraphQL
- `src/server/linear/client.test.ts` — unit tests with mocked fetch
- `src/server/agent-starter.ts` — shared `startAgentSession(ctx, agentId, triggeredBy)` extracted from agents.ts
- `src/server/heartbeat/runner.ts` — fetches issues, writes HEARTBEAT.md, calls startAgentSession
- `src/server/heartbeat/runner.test.ts` — tests with mocked Linear client + fs
- `src/server/heartbeat/scheduler.ts` — manages node-cron jobs per agent
- `src/server/heartbeat/scheduler.test.ts` — tests with mocked node-cron
- `src/server/routes/linear.ts` — GET/POST /api/linear/config, GET /api/linear/issues
- `src/server/routes/heartbeat.ts` — POST /api/heartbeat/agents/:id/run

**Modified backend files:**
- `src/db/schema.ts` — add linearConfig table, heartbeatSchedule on agents, triggeredBy on sessions
- `src/server/routes/agents.ts` — slim start route to use startAgentSession; extend PATCH to handle heartbeatSchedule
- `src/server/routes/agents.test.ts` — update makeTestContext SQL to include new columns
- `src/server/index.ts` — mount new routes, call initScheduler after listen

**New frontend files:**
- `src/ui/src/hooks/useLinear.ts` — React Query hooks for Linear config + heartbeat run-now

**Modified frontend files:**
- `src/ui/src/api.ts` — add LinearIssue, LinearConfig types; add api.linear and api.heartbeat
- `src/ui/src/hooks/useAgents.ts` — extend useUpdateAgent to accept heartbeatSchedule
- `src/ui/src/pages/Settings.tsx` — add Linear config section
- `src/ui/src/components/AgentConfigPanel.tsx` — add heartbeat schedule section
- `src/ui/src/components/SessionList.tsx` — add triggeredBy badge

---

## Task 1: Install node-cron

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install the package**

```bash
npm install node-cron && npm install --save-dev @types/node-cron
```

- [ ] **Step 2: Verify**

```bash
node -e "const c = require('./node_modules/node-cron/dist/node-cron.js'); console.log(c.validate('* * * * *'))"
```

Expected output: `true`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add node-cron"
```

---

## Task 2: DB schema changes + migration

**Files:**
- Modify: `src/db/schema.ts`

- [ ] **Step 1: Update src/db/schema.ts**

Add the `linearConfig` table and the two new columns. Replace the file with:

```typescript
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

// better-auth required tables
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const authSession = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
})

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
})

// App tables
export const agents = sqliteTable('agents', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  adapter: text('adapter').notNull(),
  status: text('status', { enum: ['idle', 'running', 'stopped', 'error'] })
    .notNull()
    .default('idle'),
  workdir: text('workdir').notNull(),
  heartbeatSchedule: text('heartbeat_schedule'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  agentId: text('agent_id')
    .notNull()
    .references(() => agents.id),
  status: text('status', { enum: ['running', 'completed', 'failed'] })
    .notNull()
    .default('running'),
  triggeredBy: text('triggered_by', { enum: ['manual', 'heartbeat'] })
    .notNull()
    .default('manual'),
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull(),
  endedAt: integer('ended_at', { mode: 'timestamp' }),
})

export const logs = sqliteTable('logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: text('session_id')
    .notNull()
    .references(() => sessions.id),
  level: text('level', { enum: ['info', 'warn', 'error', 'debug'] })
    .notNull()
    .default('info'),
  message: text('message').notNull(),
  timestamp: integer('timestamp', { mode: 'timestamp' }).notNull(),
})

export const linearConfig = sqliteTable('linear_config', {
  id: text('id').primaryKey(),
  apiKey: text('api_key').notNull(),
  teamId: text('team_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})
```

- [ ] **Step 2: Generate migration**

```bash
npm run db:generate
```

Expected: a new file appears in `src/db/migrations/` (e.g. `0002_*.sql`). Inspect it — it should add `heartbeat_schedule`, `triggered_by`, and the `linear_config` table.

- [ ] **Step 3: Run tests to confirm nothing broke**

```bash
npm test
```

Expected: all existing tests still pass (the new columns are nullable/have defaults).

- [ ] **Step 4: Commit**

```bash
git add src/db/schema.ts src/db/migrations/
git commit -m "feat: schema — heartbeatSchedule, triggeredBy, linearConfig table"
```

---

## Task 3: Linear API client

**Files:**
- Create: `src/server/linear/client.ts`
- Create: `src/server/linear/client.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/server/linear/client.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { fetchLinearIssues } from './client.js'

describe('fetchLinearIssues', () => {
  it('returns mapped issues on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          issues: {
            nodes: [{
              id: 'id1',
              identifier: 'PROJ-1',
              title: 'Fix auth bug',
              description: 'Users get logged out',
              url: 'https://linear.app/team/PROJ/issue/PROJ-1',
              state: { name: 'Todo' },
            }],
          },
        },
      }),
    }))
    const issues = await fetchLinearIssues('lin_api_key', 'team1')
    expect(issues).toHaveLength(1)
    expect(issues[0]).toEqual({
      id: 'id1',
      identifier: 'PROJ-1',
      title: 'Fix auth bug',
      description: 'Users get logged out',
      status: 'Todo',
      url: 'https://linear.app/team/PROJ/issue/PROJ-1',
    })
    vi.unstubAllGlobals()
  })

  it('throws on non-ok HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
    await expect(fetchLinearIssues('bad', 'team')).rejects.toThrow('Linear API error: 401')
    vi.unstubAllGlobals()
  })

  it('throws on GraphQL errors in response body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ errors: [{ message: 'Not authorized' }] }),
    }))
    await expect(fetchLinearIssues('key', 'team')).rejects.toThrow('Linear GraphQL error')
    vi.unstubAllGlobals()
  })

  it('returns empty array when no issues', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { issues: { nodes: [] } } }),
    }))
    const issues = await fetchLinearIssues('key', 'team')
    expect(issues).toEqual([])
    vi.unstubAllGlobals()
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npm test -- src/server/linear/client.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: 4 failures — `fetchLinearIssues` not found.

- [ ] **Step 3: Implement the client**

Create `src/server/linear/client.ts`:

```typescript
export interface LinearIssue {
  id: string
  identifier: string
  title: string
  description: string | null
  status: string
  url: string
}

const ISSUES_QUERY = `
  query FetchIssues($teamId: String!) {
    issues(
      filter: {
        team: { id: { eq: $teamId } }
        state: { type: { nin: ["completed", "cancelled"] } }
      }
      first: 50
    ) {
      nodes {
        id
        identifier
        title
        description
        url
        state { name }
      }
    }
  }
`

interface RawNode {
  id: string
  identifier: string
  title: string
  description: string | null
  url: string
  state: { name: string }
}

interface GraphQLResponse {
  data?: { issues?: { nodes?: RawNode[] } }
  errors?: Array<{ message: string }>
}

export async function fetchLinearIssues(apiKey: string, teamId: string): Promise<LinearIssue[]> {
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey,
    },
    body: JSON.stringify({ query: ISSUES_QUERY, variables: { teamId } }),
  })
  if (!res.ok) throw new Error(`Linear API error: ${res.status}`)
  const body = await res.json() as GraphQLResponse
  if (body.errors?.length) throw new Error(`Linear GraphQL error: ${JSON.stringify(body.errors)}`)
  return (body.data?.issues?.nodes ?? []).map(n => ({
    id: n.id,
    identifier: n.identifier,
    title: n.title,
    description: n.description,
    status: n.state.name,
    url: n.url,
  }))
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- src/server/linear/client.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: 4 passing.

- [ ] **Step 5: Commit**

```bash
git add src/server/linear/client.ts src/server/linear/client.test.ts
git commit -m "feat: Linear GraphQL client"
```

---

## Task 4: Extract startAgentSession helper

**Files:**
- Create: `src/server/agent-starter.ts`
- Modify: `src/server/routes/agents.ts`
- Modify: `src/server/routes/agents.test.ts`

- [ ] **Step 1: Create src/server/agent-starter.ts**

```typescript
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
```

- [ ] **Step 2: Update agents.test.ts to add new columns to makeTestContext SQL**

In `src/server/routes/agents.test.ts`, update the `makeTestContext` function's `sqlite.exec` call to add the two new columns:

```typescript
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
      status TEXT NOT NULL DEFAULT 'running',
      triggered_by TEXT NOT NULL DEFAULT 'manual',
      started_at INTEGER NOT NULL, ended_at INTEGER
    );
  `)
```

- [ ] **Step 3: Slim down the POST /:id/start handler in agents.ts to use startAgentSession**

Replace the entire `router.post('/:id/start', ...)` handler with:

```typescript
import { startAgentSession } from '../agent-starter.js'

// ...inside agentsRouter(ctx):

router.post('/:id/start', async (req, res) => {
  const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  if (!agent) return res.status(404).json({ error: 'Agent not found' })
  try {
    const result = await startAgentSession(ctx, req.params.id, 'manual')
    res.json(result)
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start agent' })
  }
})
```

- [ ] **Step 4: Run all tests to confirm nothing broke**

```bash
npm test -- --reporter=verbose 2>&1 | tail -15
```

Expected: all existing tests still pass.

- [ ] **Step 5: Commit**

```bash
git add src/server/agent-starter.ts src/server/routes/agents.ts src/server/routes/agents.test.ts
git commit -m "refactor: extract startAgentSession helper, add triggeredBy to sessions"
```

---

## Task 5: Heartbeat runner

**Files:**
- Create: `src/server/heartbeat/runner.ts`
- Create: `src/server/heartbeat/runner.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/server/heartbeat/runner.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { eq } from 'drizzle-orm'
import { agents, sessions, linearConfig } from '../../db/schema.js'
import { AdapterManager } from '../../adapters/index.js'
import type { AppContext } from '../context.js'

vi.mock('../linear/client.js', () => ({
  fetchLinearIssues: vi.fn().mockResolvedValue([]),
}))

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>()
  return { ...actual, writeFileSync: vi.fn() }
})

function makeCtx(): AppContext {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
      status TEXT NOT NULL DEFAULT 'running', triggered_by TEXT NOT NULL DEFAULT 'manual',
      started_at INTEGER NOT NULL, ended_at INTEGER
    );
    CREATE TABLE linear_config (
      id TEXT PRIMARY KEY, api_key TEXT NOT NULL, team_id TEXT NOT NULL, created_at INTEGER NOT NULL
    );
  `)
  const db = drizzle(sqlite) as unknown as import('../../db/index.js').Db
  const adapters = new AdapterManager()
  adapters.register('claude-local', () => ({
    name: 'claude-local', async start() {}, async stop() {},
    status() { return 'running' as const }, onLog() {},
  }))
  return { db, adapters, broadcast: vi.fn() }
}

describe('runHeartbeat', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('starts agent session with triggeredBy = heartbeat', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const result = await runHeartbeat(ctx, 'a1')
    expect(result.sessionId).toBeTruthy()
    const session = ctx.db.select().from(sessions).where(eq(sessions.id, result.sessionId)).get()
    expect(session?.triggeredBy).toBe('heartbeat')
  })

  it('throws when agent does not exist', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const ctx = makeCtx()
    await expect(runHeartbeat(ctx, 'ghost')).rejects.toThrow('Agent ghost not found')
  })

  it('writes HEARTBEAT.md to workdir when Linear is configured', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const { fetchLinearIssues } = await import('../linear/client.js')
    const { writeFileSync } = await import('fs')
    vi.mocked(fetchLinearIssues).mockResolvedValueOnce([{
      id: '1', identifier: 'PROJ-1', title: 'Fix login', description: null, status: 'Todo',
      url: 'https://linear.app/test',
    }])
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    ctx.db.insert(linearConfig).values({ id: 'default', apiKey: 'key', teamId: 'team1', createdAt: now }).run()
    await runHeartbeat(ctx, 'a1')
    expect(writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining('HEARTBEAT.md'),
      expect.stringContaining('PROJ-1')
    )
  })

  it('starts agent even when Linear fetch fails', async () => {
    const { runHeartbeat } = await import('./runner.js')
    const { fetchLinearIssues } = await import('../linear/client.js')
    vi.mocked(fetchLinearIssues).mockRejectedValueOnce(new Error('Network error'))
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    ctx.db.insert(linearConfig).values({ id: 'default', apiKey: 'key', teamId: 'team1', createdAt: now }).run()
    const result = await runHeartbeat(ctx, 'a1')
    expect(result.sessionId).toBeTruthy()
  })
})
```

- [ ] **Step 2: Run to confirm they fail**

```bash
npm test -- src/server/heartbeat/runner.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: failures — `runner.js` not found.

- [ ] **Step 3: Implement the runner**

Create `src/server/heartbeat/runner.ts`:

```typescript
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
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- src/server/heartbeat/runner.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: 4 passing.

- [ ] **Step 5: Commit**

```bash
git add src/server/heartbeat/runner.ts src/server/heartbeat/runner.test.ts
git commit -m "feat: heartbeat runner — writes HEARTBEAT.md and starts agent"
```

---

## Task 6: Heartbeat scheduler

**Files:**
- Create: `src/server/heartbeat/scheduler.ts`
- Create: `src/server/heartbeat/scheduler.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/server/heartbeat/scheduler.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents } from '../../db/schema.js'
import { AdapterManager } from '../../adapters/index.js'
import type { AppContext } from '../context.js'

const mockStop = vi.fn()
const mockTask = { stop: mockStop }

vi.mock('node-cron', () => ({
  validate: vi.fn((s: string) => s !== 'INVALID'),
  schedule: vi.fn(() => mockTask),
}))

vi.mock('./runner.js', () => ({
  runHeartbeat: vi.fn().mockResolvedValue({ sessionId: 'sid' }),
}))

function makeCtx(): AppContext {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      heartbeat_schedule TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
  `)
  const db = drizzle(sqlite) as unknown as import('../../db/index.js').Db
  return { db, adapters: new AdapterManager(), broadcast: vi.fn() }
}

describe('scheduler', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('scheduleAgent calls node-cron.schedule with the expression', async () => {
    const { scheduleAgent } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a1', '*/5 * * * *')
    expect(schedule).toHaveBeenCalledWith('*/5 * * * *', expect.any(Function))
  })

  it('scheduleAgent does not schedule invalid expression', async () => {
    const { scheduleAgent } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a1', 'INVALID')
    expect(schedule).not.toHaveBeenCalled()
  })

  it('unscheduleAgent stops the job', async () => {
    const { scheduleAgent, unscheduleAgent } = await import('./scheduler.js')
    const ctx = makeCtx()
    scheduleAgent(ctx, 'a2', '0 * * * *')
    unscheduleAgent('a2')
    expect(mockStop).toHaveBeenCalled()
  })

  it('initScheduler schedules agents that have a heartbeatSchedule', async () => {
    const { initScheduler } = await import('./scheduler.js')
    const { schedule } = await import('node-cron')
    const ctx = makeCtx()
    const now = new Date()
    ctx.db.insert(agents).values({
      id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp',
      createdAt: now, updatedAt: now, heartbeatSchedule: '0 * * * *',
    }).run()
    ctx.db.insert(agents).values({
      id: 'a2', name: 'Agent 2', adapter: 'claude-local', workdir: '/tmp',
      createdAt: now, updatedAt: now,
    }).run()
    initScheduler(ctx)
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(schedule).toHaveBeenCalledWith('0 * * * *', expect.any(Function))
  })
})
```

- [ ] **Step 2: Run to confirm they fail**

```bash
npm test -- src/server/heartbeat/scheduler.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: failures — `scheduler.js` not found.

- [ ] **Step 3: Implement the scheduler**

Create `src/server/heartbeat/scheduler.ts`:

```typescript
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
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- src/server/heartbeat/scheduler.test.ts --reporter=verbose 2>&1 | tail -10
```

Expected: 4 passing.

- [ ] **Step 5: Commit**

```bash
git add src/server/heartbeat/scheduler.ts src/server/heartbeat/scheduler.test.ts
git commit -m "feat: heartbeat scheduler with node-cron"
```

---

## Task 7: New routes + update agents.ts PATCH + mount in server/index.ts

**Files:**
- Create: `src/server/routes/linear.ts`
- Create: `src/server/routes/heartbeat.ts`
- Modify: `src/server/routes/agents.ts`
- Modify: `src/server/index.ts`

- [ ] **Step 1: Create src/server/routes/linear.ts**

```typescript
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
```

- [ ] **Step 2: Create src/server/routes/heartbeat.ts**

```typescript
import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { agents } from '../../db/schema.js'
import { runHeartbeat } from '../heartbeat/runner.js'
import type { AppContext } from '../context.js'

export function heartbeatRouter(ctx: AppContext) {
  const router = Router()

  router.post('/agents/:id/run', async (req, res) => {
    const agent = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    try {
      const result = await runHeartbeat(ctx, req.params.id)
      res.json(result)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Heartbeat failed' })
    }
  })

  return router
}
```

- [ ] **Step 3: Extend UpdateAgentSchema and PATCH handler in agents.ts to handle heartbeatSchedule**

In `src/server/routes/agents.ts`, update the schema and add scheduler calls. At the top, add the import:

```typescript
import { scheduleAgent, unscheduleAgent } from '../heartbeat/scheduler.js'
```

Replace `UpdateAgentSchema` with:

```typescript
const UpdateAgentSchema = z.object({
  name: z.string().min(1).optional(),
  adapter: z.string().min(1).optional(),
  workdir: z.string().min(1).optional(),
  heartbeatSchedule: z.string().nullable().optional(),
}).refine(data => Object.keys(data).length > 0, { message: 'At least one field required' })
```

Replace the PATCH handler with:

```typescript
router.patch('/:id', async (req, res) => {
  const parsed = UpdateAgentSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
  const existing = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  if (!existing) return res.status(404).json({ error: 'Agent not found' })
  ctx.db.update(agents)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(agents.id, req.params.id))
    .run()
  if ('heartbeatSchedule' in parsed.data) {
    if (parsed.data.heartbeatSchedule) {
      scheduleAgent(ctx, req.params.id, parsed.data.heartbeatSchedule)
    } else {
      unscheduleAgent(req.params.id)
    }
  }
  const updated = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  res.json(updated)
})
```

- [ ] **Step 4: Mount routes and init scheduler in server/index.ts**

Add imports at the top:

```typescript
import { linearRouter } from './routes/linear.js'
import { heartbeatRouter } from './routes/heartbeat.js'
import { initScheduler } from './heartbeat/scheduler.js'
```

After `app.use('/api/activity', activityRouter(ctx))`, add:

```typescript
  app.use('/api/linear', linearRouter(ctx))
  app.use('/api/heartbeat', heartbeatRouter(ctx))
```

Replace the `httpServer.listen(...)` call with:

```typescript
  httpServer.listen(PORT, HOST, () => {
    console.log(`[overwatch] Server running at http://${HOST}:${PORT}`)
    initScheduler(ctx)
  })
```

- [ ] **Step 5: Run all tests**

```bash
npm test 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/server/routes/linear.ts src/server/routes/heartbeat.ts src/server/routes/agents.ts src/server/index.ts
git commit -m "feat: linear + heartbeat routes, scheduler init on server start"
```

---

## Task 8: Frontend — API client + hooks

**Files:**
- Modify: `src/ui/src/api.ts`
- Modify: `src/ui/src/hooks/useAgents.ts`
- Create: `src/ui/src/hooks/useLinear.ts`

- [ ] **Step 1: Update src/ui/src/api.ts**

Add new types and namespaces. The full updated file:

```typescript
export interface Agent {
  id: string
  name: string
  adapter: string
  status: 'idle' | 'running' | 'stopped' | 'error'
  workdir: string
  heartbeatSchedule: string | null
  createdAt: string
  updatedAt: string
}

export interface Session {
  id: string
  agentId: string
  status: 'running' | 'completed' | 'failed'
  triggeredBy: 'manual' | 'heartbeat'
  startedAt: string
  endedAt: string | null
}

export interface LogEntry {
  id: number
  sessionId: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  timestamp: string
}

export interface ActivityEvent {
  id: string
  type: 'session_started' | 'session_ended' | 'session_failed'
  agentId: string
  agentName: string
  sessionId: string
  timestamp: string
}

export interface LinearIssue {
  id: string
  identifier: string
  title: string
  description: string | null
  status: string
  url: string
}

export interface LinearConfig {
  teamId: string
}

const BASE = '/api'

function checkOk(r: Response): Response {
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${r.statusText}`)
  return r
}

export const api = {
  agents: {
    list: (): Promise<Agent[]> =>
      fetch(`${BASE}/agents`).then(checkOk).then(r => r.json()),
    get: (id: string): Promise<Agent> =>
      fetch(`${BASE}/agents/${id}`).then(checkOk).then(r => r.json()),
    create: (data: Pick<Agent, 'name' | 'adapter' | 'workdir'>): Promise<Agent> =>
      fetch(`${BASE}/agents`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(checkOk).then(r => r.json()),
    update: (id: string, data: Partial<Pick<Agent, 'name' | 'adapter' | 'workdir' | 'heartbeatSchedule'>>): Promise<Agent> =>
      fetch(`${BASE}/agents/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(checkOk).then(r => r.json()),
    start: (id: string): Promise<{ sessionId: string }> =>
      fetch(`${BASE}/agents/${id}/start`, { method: 'POST' }).then(checkOk).then(r => r.json()),
    stop: (id: string): Promise<void> =>
      fetch(`${BASE}/agents/${id}/stop`, { method: 'POST' }).then(checkOk).then(() => {}),
  },
  sessions: {
    list: (agentId: string): Promise<Session[]> =>
      fetch(`${BASE}/sessions?agentId=${agentId}`).then(checkOk).then(r => r.json()),
    logs: (sessionId: string): Promise<LogEntry[]> =>
      fetch(`${BASE}/logs?sessionId=${sessionId}`).then(checkOk).then(r => r.json()),
  },
  activity: {
    list: (limit = 100): Promise<ActivityEvent[]> =>
      fetch(`${BASE}/activity?limit=${limit}`).then(checkOk).then(r => r.json()),
  },
  linear: {
    getConfig: (): Promise<LinearConfig | null> =>
      fetch(`${BASE}/linear/config`).then(checkOk).then(r => r.json()),
    saveConfig: (data: { apiKey: string; teamId: string }): Promise<void> =>
      fetch(`${BASE}/linear/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(checkOk).then(() => {}),
    testIssues: (): Promise<LinearIssue[]> =>
      fetch(`${BASE}/linear/issues`).then(checkOk).then(r => r.json()),
  },
  heartbeat: {
    runNow: (agentId: string): Promise<{ sessionId: string }> =>
      fetch(`${BASE}/heartbeat/agents/${agentId}/run`, { method: 'POST' })
        .then(checkOk).then(r => r.json()),
  },
}
```

- [ ] **Step 2: Update useUpdateAgent in src/ui/src/hooks/useAgents.ts to accept heartbeatSchedule**

Replace the `useUpdateAgent` function:

```typescript
export function useUpdateAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Pick<Agent, 'name' | 'adapter' | 'workdir' | 'heartbeatSchedule'>> }) =>
      api.agents.update(id, data),
    onSuccess: (_result, { id }) => {
      qc.invalidateQueries({ queryKey: ['agents'] })
      qc.invalidateQueries({ queryKey: ['agent', id] })
    },
  })
}
```

- [ ] **Step 3: Create src/ui/src/hooks/useLinear.ts**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.js'

export function useLinearConfig() {
  return useQuery({
    queryKey: ['linear-config'],
    queryFn: api.linear.getConfig,
  })
}

export function useSaveLinearConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.linear.saveConfig,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['linear-config'] }),
  })
}

export function useTestLinear() {
  return useMutation({
    mutationFn: api.linear.testIssues,
  })
}

export function useRunHeartbeat() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (agentId: string) => api.heartbeat.runNow(agentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agents'] })
      qc.invalidateQueries({ queryKey: ['sessions'] })
    },
  })
}
```

- [ ] **Step 4: Commit**

```bash
git add src/ui/src/api.ts src/ui/src/hooks/useAgents.ts src/ui/src/hooks/useLinear.ts
git commit -m "feat: frontend API types and hooks for Linear + heartbeat"
```

---

## Task 9: Settings page — Linear section

**Files:**
- Modify: `src/ui/src/pages/Settings.tsx`

- [ ] **Step 1: Replace src/ui/src/pages/Settings.tsx**

```typescript
import React, { useState, useEffect } from 'react'
import { useLinearConfig, useSaveLinearConfig, useTestLinear } from '../hooks/useLinear.js'

export function Settings() {
  const { data: savedConfig } = useLinearConfig()
  const saveConfig = useSaveLinearConfig()
  const testLinear = useTestLinear()

  const [apiKey, setApiKey] = useState('')
  const [teamId, setTeamId] = useState('')
  const [testResult, setTestResult] = useState<string | null>(null)

  useEffect(() => {
    if (savedConfig) setTeamId(savedConfig.teamId)
  }, [savedConfig])

  const handleSave = async () => {
    await saveConfig.mutateAsync({ apiKey, teamId })
    setApiKey('')
    setTestResult(null)
  }

  const handleTest = async () => {
    setTestResult(null)
    try {
      const issues = await testLinear.mutateAsync()
      setTestResult(`✓ Connected — ${issues.length} open issue${issues.length !== 1 ? 's' : ''} found`)
    } catch (err) {
      setTestResult(`✗ ${err instanceof Error ? err.message : 'Connection failed'}`)
    }
  }

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '7px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 12, outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    fontSize: 10, color: '#6b7280', marginBottom: 5,
    display: 'block', textTransform: 'uppercase', letterSpacing: '.5px',
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Settings</h1>

      {/* Server info */}
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480, marginBottom: 16 }}>
        <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Server</div>
        <div style={{ display: 'flex', gap: 12, color: '#9ca3af', fontSize: 12 }}>
          <span style={{ width: 80, flexShrink: 0 }}>URL</span>
          <code style={{ color: '#e5e7eb', fontFamily: 'monospace' }}>{window.location.origin}</code>
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>
          Set <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_SECRET</code> and{' '}
          <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_URL</code>{' '}
          in your <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>.env</code> file, then restart.
        </div>
      </div>

      {/* Linear */}
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480 }}>
        <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 16 }}>Linear</div>

        {savedConfig && (
          <div style={{ fontSize: 11, color: '#22c55e', marginBottom: 12 }}>
            ✓ Connected to team <code style={{ fontFamily: 'monospace' }}>{savedConfig.teamId}</code>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={labelStyle}>API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder={savedConfig ? '(leave blank to keep existing)' : 'lin_api_...'}
              style={fieldStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Team ID</label>
            <input
              value={teamId}
              onChange={e => setTeamId(e.target.value)}
              placeholder="your-team-id"
              style={fieldStyle}
            />
          </div>

          {testResult && (
            <div style={{ fontSize: 12, color: testResult.startsWith('✓') ? '#22c55e' : '#ef4444' }}>
              {testResult}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleTest}
              disabled={testLinear.isPending || !teamId || (!apiKey && !savedConfig)}
              style={{ padding: '6px 12px', borderRadius: 5, border: '1px solid #374151', background: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 11 }}
            >
              {testLinear.isPending ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              onClick={handleSave}
              disabled={saveConfig.isPending || !teamId || (!apiKey && !savedConfig)}
              style={{ padding: '6px 12px', borderRadius: 5, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 11 }}
            >
              {saveConfig.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/pages/Settings.tsx
git commit -m "feat: Linear config section in Settings page"
```

---

## Task 10: AgentConfigPanel — heartbeat schedule section

**Files:**
- Modify: `src/ui/src/components/AgentConfigPanel.tsx`

- [ ] **Step 1: Replace src/ui/src/components/AgentConfigPanel.tsx**

```typescript
import React, { useState, useEffect } from 'react'
import { useUpdateAgent } from '../hooks/useAgents.js'
import { useRunHeartbeat } from '../hooks/useLinear.js'
import type { Agent } from '../api.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

function describeCron(expr: string): string {
  const parts = expr.trim().split(/\s+/)
  // node-cron uses 6 fields (with seconds) or 5 fields (without)
  const [a, b, c] = parts.length === 6 ? parts.slice(1) : parts
  if (b === '*' && c === '*') {
    if (a.startsWith('*/')) return `every ${a.slice(2)} minutes`
    if (a === '*') return 'every minute'
  }
  if (a === '0' && c === '*') {
    if (b.startsWith('*/')) return `every ${b.slice(2)} hours`
  }
  if (a === '0' && b === '0' && c === '*') return 'once a day at midnight'
  return expr
}

export function AgentConfigPanel({ agent }: { agent: Agent }) {
  const [name, setName] = useState(agent.name)
  const [adapter, setAdapter] = useState(agent.adapter)
  const [workdir, setWorkdir] = useState(agent.workdir)
  const [schedule, setSchedule] = useState(agent.heartbeatSchedule ?? '')
  const updateAgent = useUpdateAgent()
  const runHeartbeat = useRunHeartbeat()

  useEffect(() => {
    setName(agent.name)
    setAdapter(agent.adapter)
    setWorkdir(agent.workdir)
    setSchedule(agent.heartbeatSchedule ?? '')
  }, [agent.id])

  const isDirty = name !== agent.name
    || adapter !== agent.adapter
    || workdir !== agent.workdir
    || schedule !== (agent.heartbeatSchedule ?? '')

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '7px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 12, outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    fontSize: 10, color: '#6b7280', marginBottom: 5,
    display: 'block', textTransform: 'uppercase', letterSpacing: '.5px',
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
      <div>
        <label style={labelStyle}>Name</label>
        <input value={name} onChange={e => setName(e.target.value)} style={fieldStyle} />
      </div>
      <div>
        <label style={labelStyle}>Adapter</label>
        <select value={adapter} onChange={e => setAdapter(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
          {ADAPTERS.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div>
        <label style={labelStyle}>Working Directory</label>
        <input value={workdir} onChange={e => setWorkdir(e.target.value)} style={fieldStyle} />
      </div>

      {/* Heartbeat section */}
      <div style={{ borderTop: '1px solid #1f2937', paddingTop: 14 }}>
        <label style={labelStyle}>Heartbeat Schedule</label>
        <input
          value={schedule}
          onChange={e => setSchedule(e.target.value)}
          placeholder="0 */30 * * * * (every 30 min) — leave blank to disable"
          style={fieldStyle}
        />
        {schedule && (
          <div style={{ fontSize: 10, color: '#6b7280', marginTop: 4 }}>
            {describeCron(schedule)}
          </div>
        )}
        <button
          onClick={() => runHeartbeat.mutate(agent.id)}
          disabled={runHeartbeat.isPending}
          style={{
            marginTop: 8, padding: '4px 10px', borderRadius: 4,
            border: '1px solid #374151', background: 'none', color: '#9ca3af',
            cursor: 'pointer', fontSize: 11,
          }}
        >
          {runHeartbeat.isPending ? 'Running...' : 'Run now'}
        </button>
      </div>

      <div>
        <label style={labelStyle}>Agent ID</label>
        <div style={{ fontSize: 11, color: '#6b7280', fontFamily: 'monospace' }}>{agent.id}</div>
      </div>

      {isDirty && (
        <button
          onClick={() => updateAgent.mutate({
            id: agent.id,
            data: { name, adapter, workdir, heartbeatSchedule: schedule || null },
          })}
          disabled={updateAgent.isPending}
          style={{
            padding: '7px 14px', borderRadius: 5, border: 'none',
            background: '#4f46e5', color: '#fff', fontSize: 12,
            cursor: 'pointer', alignSelf: 'flex-start',
          }}
        >
          {updateAgent.isPending ? 'Saving...' : 'Save Changes'}
        </button>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/AgentConfigPanel.tsx
git commit -m "feat: heartbeat schedule config in AgentConfigPanel"
```

---

## Task 11: SessionList — triggeredBy badge

**Files:**
- Modify: `src/ui/src/components/SessionList.tsx`

- [ ] **Step 1: Replace src/ui/src/components/SessionList.tsx**

```typescript
import React from 'react'
import { useSessions } from '../hooks/useAgents.js'

function formatDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return 'running'
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime()
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

export function SessionList({ agentId }: { agentId: string }) {
  const { data: sessions = [], isLoading } = useSessions(agentId)

  if (isLoading) {
    return <div style={{ padding: 16, color: '#6b7280', fontSize: 12 }}>Loading...</div>
  }
  if (sessions.length === 0) {
    return <div style={{ padding: 16, color: '#6b7280', fontSize: 12 }}>No sessions yet.</div>
  }

  return (
    <div style={{ overflowY: 'auto', flex: 1, padding: '8px 12px' }}>
      {sessions.map(session => {
        const statusColor = session.status === 'running' ? '#22c55e'
          : session.status === 'failed' ? '#ef4444'
          : '#9ca3af'
        const statusBg = session.status === 'running' ? '#14532d'
          : session.status === 'failed' ? '#450a0a'
          : '#1f2937'

        return (
          <div key={session.id} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 10px', borderRadius: 6, marginBottom: 4,
            background: '#1a1d27', border: '1px solid #1f2937', fontSize: 12,
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: statusColor, display: 'inline-block' }} />
            <span style={{ color: '#e5e7eb', flex: 1 }}>
              {new Date(session.startedAt).toLocaleString()}
            </span>
            <span style={{ color: '#6b7280', fontSize: 11 }}>
              {formatDuration(session.startedAt, session.endedAt)}
            </span>
            {session.triggeredBy === 'heartbeat' && (
              <span style={{
                fontSize: 9, padding: '1px 5px', borderRadius: 3,
                background: '#1e1b4b', color: '#a78bfa',
              }}>
                heartbeat
              </span>
            )}
            <span style={{
              fontSize: 9, padding: '1px 6px', borderRadius: 3,
              background: statusBg, color: statusColor,
            }}>
              {session.status}
            </span>
          </div>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/SessionList.tsx
git commit -m "feat: show heartbeat trigger badge in SessionList"
```

---

## Task 12: Final typecheck + tests

**Files:** none (verification only)

- [ ] **Step 1: Run full typecheck**

```bash
npm run typecheck
```

Expected: no errors. If there are errors, read each one and fix before proceeding.

- [ ] **Step 2: Run all tests**

```bash
npm test
```

Expected: all tests pass. The test count should be higher than before (new tests for linear client, runner, scheduler).

- [ ] **Step 3: Push**

```bash
git push
```
