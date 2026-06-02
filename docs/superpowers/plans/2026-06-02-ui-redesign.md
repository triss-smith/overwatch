# UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the overwatch React UI from a minimal two-panel prototype into a multi-page dark-themed monitoring dashboard with icon sidebar, React Router v6, and React Query.

**Architecture:** Persistent `Shell` layout (icon sidebar + `<Outlet>`) wraps four pages — Dashboard, Agents (master-detail), Activity, Settings. Server state is managed by React Query with a singleton WebSocket context that invalidates caches on events. The backend gains a PATCH agent endpoint and a new `/api/activity` route.

**Tech Stack:** React 18, React Router v6, @tanstack/react-query v5, TypeScript, Vite, Express 5, Drizzle ORM, better-sqlite3

---

## File Map

**New frontend files:**
- `src/ui/src/index.css` — global CSS reset + design tokens + keyframes
- `src/ui/src/layout/Shell.tsx` — icon sidebar + `<Outlet>`, mounts `WebSocketProvider`
- `src/ui/src/pages/Dashboard.tsx` — metric cards + agent summary + activity feed
- `src/ui/src/pages/Agents.tsx` — master-detail shell
- `src/ui/src/pages/Activity.tsx` — full activity log
- `src/ui/src/pages/Settings.tsx` — server info
- `src/ui/src/components/StatusDot.tsx` — colored status indicator
- `src/ui/src/components/MetricCard.tsx` — KPI card
- `src/ui/src/components/AgentDetail.tsx` — right panel with tabs (Live Log / Sessions / Config)
- `src/ui/src/components/SessionList.tsx` — Sessions tab content
- `src/ui/src/components/AgentConfigPanel.tsx` — Config tab (editable name/adapter/workdir)
- `src/ui/src/components/ActivityFeed.tsx` — timestamped event list
- `src/ui/src/components/NewAgentModal.tsx` — modal for creating agents
- `src/ui/src/hooks/useWebSocket.ts` — singleton WS connection + context + subscribe helper
- `src/ui/src/hooks/useAgents.ts` — React Query hooks for all server state

**Modified frontend files:**
- `src/ui/src/main.tsx` — import CSS, wrap with QueryClientProvider
- `src/ui/src/App.tsx` — replace with RouterProvider + route tree
- `src/ui/src/api.ts` — add types (Session, ActivityEvent) + new API calls
- `src/ui/src/components/AgentList.tsx` — NavLink routing, dark theme
- `src/ui/src/components/LogViewer.tsx` — hybrid style (tool highlighting, timestamps)

**New backend files:**
- `src/server/routes/activity.ts` — GET /api/activity

**Modified backend files:**
- `src/server/routes/agents.ts` — add PATCH /:id, broadcast session events
- `src/server/routes/agents.test.ts` — tests for PATCH /:id
- `src/server/ws.ts` — add new WsEvent types
- `src/server/index.ts` — mount activity router

---

## Task 1: Install frontend dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install react-router-dom and @tanstack/react-query**

```bash
npm install react-router-dom @tanstack/react-query
```

- [ ] **Step 2: Verify install succeeded**

```bash
node -e "require('./node_modules/react-router-dom/package.json'); require('./node_modules/@tanstack/react-query/package.json'); console.log('ok')"
```

Expected output: `ok`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add react-router-dom and react-query"
```

---

## Task 2: Backend — PATCH /api/agents/:id + GET /api/activity

**Files:**
- Modify: `src/server/routes/agents.ts`
- Modify: `src/server/routes/agents.test.ts`
- Create: `src/server/routes/activity.ts`
- Modify: `src/server/index.ts`

- [ ] **Step 1: Write failing tests for PATCH /api/agents/:id**

Add to `src/server/routes/agents.test.ts` after the existing describe blocks:

```typescript
describe('PATCH /api/agents/:id', () => {
  it('updates agent name and returns updated agent', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Old Name', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).patch('/api/agents/a1').send({ name: 'New Name' })
    expect(res.status).toBe(200)
    expect(res.body.name).toBe('New Name')
    expect(res.body.adapter).toBe('claude-local')
  })

  it('returns 404 for nonexistent agent', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).patch('/api/agents/nonexistent').send({ name: 'X' })
    expect(res.status).toBe(404)
  })

  it('returns 400 for invalid payload', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).patch('/api/agents/a1').send({ name: '' })
    expect(res.status).toBe(400)
  })
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npm test -- --reporter=verbose 2>&1 | tail -20
```

Expected: 3 new failing tests with "is not a function" or similar.

- [ ] **Step 3: Add PATCH handler to agents.ts**

In `src/server/routes/agents.ts`, add the `UpdateAgentSchema` and route after the existing `router.delete` handler (before `router.post('/:id/start')`):

```typescript
const UpdateAgentSchema = z.object({
  name: z.string().min(1).optional(),
  adapter: z.string().min(1).optional(),
  workdir: z.string().min(1).optional(),
})

router.patch('/:id', async (req, res) => {
  const parsed = UpdateAgentSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
  const existing = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  if (!existing) return res.status(404).json({ error: 'Agent not found' })
  ctx.db.update(agents)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(agents.id, req.params.id))
    .run()
  const updated = ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  res.json(updated)
})
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- --reporter=verbose 2>&1 | tail -20
```

Expected: all tests pass including the 3 new PATCH ones.

- [ ] **Step 5: Create src/server/routes/activity.ts**

```typescript
import { Router } from 'express'
import { desc, eq } from 'drizzle-orm'
import { sessions, agents } from '../../db/schema.js'
import type { AppContext } from '../context.js'

interface ActivityEvent {
  id: string
  type: 'session_started' | 'session_ended' | 'session_failed'
  agentId: string
  agentName: string
  sessionId: string
  timestamp: string
}

export function activityRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 100, 200)
    const rows = ctx.db
      .select({
        sessionId: sessions.id,
        agentId: sessions.agentId,
        agentName: agents.name,
        status: sessions.status,
        startedAt: sessions.startedAt,
        endedAt: sessions.endedAt,
      })
      .from(sessions)
      .innerJoin(agents, eq(sessions.agentId, agents.id))
      .orderBy(desc(sessions.startedAt))
      .limit(limit)
      .all()

    const events: ActivityEvent[] = rows.flatMap(row => {
      const evts: ActivityEvent[] = [{
        id: `${row.sessionId}-start`,
        type: 'session_started',
        agentId: row.agentId,
        agentName: row.agentName,
        sessionId: row.sessionId,
        timestamp: (row.startedAt as Date).toISOString(),
      }]
      if (row.endedAt) {
        evts.push({
          id: `${row.sessionId}-end`,
          type: row.status === 'failed' ? 'session_failed' : 'session_ended',
          agentId: row.agentId,
          agentName: row.agentName,
          sessionId: row.sessionId,
          timestamp: (row.endedAt as Date).toISOString(),
        })
      }
      return evts
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit)

    res.json(events)
  })

  return router
}
```

- [ ] **Step 6: Fix sessions ordering in src/server/routes/sessions.ts**

Add `desc` to the import and sort the agentId query newest-first:

```typescript
import { eq, desc } from 'drizzle-orm'
```

Replace the `agentId` branch:

```typescript
const rows = agentId
  ? ctx.db.select().from(sessions)
      .where(eq(sessions.agentId, String(agentId)))
      .orderBy(desc(sessions.startedAt))
      .all()
  : ctx.db.select().from(sessions).orderBy(desc(sessions.startedAt)).all()
```

- [ ] **Step 7: Mount activity router in src/server/index.ts**

Add the import and mount after the existing routes:

```typescript
import { activityRouter } from './routes/activity.js'
```

After `app.use('/api/logs', logsRouter(ctx))`, add:

```typescript
app.use('/api/activity', activityRouter(ctx))
```

- [ ] **Step 8: Commit**

```bash
git add src/server/routes/agents.ts src/server/routes/agents.test.ts src/server/routes/activity.ts src/server/routes/sessions.ts src/server/index.ts
git commit -m "feat: PATCH /api/agents/:id, GET /api/activity, sessions ordered newest-first"
```

---

## Task 3: Backend — WebSocket session events

**Files:**
- Modify: `src/server/ws.ts`
- Modify: `src/server/routes/agents.ts`

- [ ] **Step 1: Expand WsEvent union in ws.ts**

Replace the existing `WsEvent` type definition in `src/server/ws.ts`:

```typescript
type WsEvent =
  | { type: 'agent:status'; agentId: string; status: string }
  | { type: 'agent:log'; agentId: string; level: string; message: string; timestamp: string }
  | { type: 'agent:session-started'; agentId: string; sessionId: string }
  | { type: 'agent:session-ended'; agentId: string; sessionId: string; exitCode: number | null }
```

- [ ] **Step 2: Broadcast session events in agents.ts**

In `src/server/routes/agents.ts`, in the `POST /:id/start` handler:

After `ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'running' })`, add:

```typescript
ctx.broadcast({ type: 'agent:session-started', agentId: agent.id, sessionId })
```

In the `onClose` callback, after `ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: finalStatus })`, add:

```typescript
ctx.broadcast({ type: 'agent:session-ended', agentId: agent.id, sessionId, exitCode: code ?? null })
```

- [ ] **Step 3: Run tests to confirm nothing broke**

```bash
npm test
```

Expected: all 25+ tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/server/ws.ts src/server/routes/agents.ts
git commit -m "feat: broadcast agent:session-started and agent:session-ended over WebSocket"
```

---

## Task 4: Global CSS + StatusDot + MetricCard

**Files:**
- Create: `src/ui/src/index.css`
- Create: `src/ui/src/components/StatusDot.tsx`
- Create: `src/ui/src/components/MetricCard.tsx`
- Modify: `src/ui/src/main.tsx`

- [ ] **Step 1: Create src/ui/src/index.css**

```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  background: #0f1117;
  color: #f9fafb;
  font-family: system-ui, -apple-system, sans-serif;
  -webkit-font-smoothing: antialiased;
}

button { font-family: inherit; }

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}
```

- [ ] **Step 2: Import index.css in main.tsx**

Replace `src/ui/src/main.tsx` with:

```typescript
import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App.js'

createRoot(document.getElementById('root')!).render(<App />)
```

- [ ] **Step 3: Create src/ui/src/components/StatusDot.tsx**

```typescript
import React from 'react'

type Status = 'idle' | 'running' | 'stopped' | 'error'

const BG: Record<Status, string> = {
  idle: '#9ca3af',
  running: '#22c55e',
  stopped: '#3b82f6',
  error: '#ef4444',
}

export function StatusDot({ status }: { status: Status }) {
  return (
    <span style={{
      display: 'inline-block',
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: BG[status] ?? '#9ca3af',
      flexShrink: 0,
    }} />
  )
}
```

- [ ] **Step 4: Create src/ui/src/components/MetricCard.tsx**

```typescript
import React from 'react'

interface Props {
  label: string
  value: number
  color: string
}

export function MetricCard({ label, value, color }: Props) {
  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #1f2937',
      borderRadius: 8,
      padding: '14px 16px',
    }}>
      <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' }}>
        {label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color, marginTop: 6 }}>
        {value}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Commit**

```bash
git add src/ui/src/index.css src/ui/src/main.tsx src/ui/src/components/StatusDot.tsx src/ui/src/components/MetricCard.tsx
git commit -m "feat: global CSS tokens, StatusDot, MetricCard"
```

---

## Task 5: API client types + new endpoints

**Files:**
- Modify: `src/ui/src/api.ts`

- [ ] **Step 1: Replace src/ui/src/api.ts with expanded version**

```typescript
export interface Agent {
  id: string
  name: string
  adapter: string
  status: 'idle' | 'running' | 'stopped' | 'error'
  workdir: string
  createdAt: string
  updatedAt: string
}

export interface Session {
  id: string
  agentId: string
  status: 'running' | 'completed' | 'failed'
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
    update: (id: string, data: Partial<Pick<Agent, 'name' | 'adapter' | 'workdir'>>): Promise<Agent> =>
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
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/api.ts
git commit -m "feat: expand API client with Session, ActivityEvent types and new endpoints"
```

---

## Task 6: React Query hooks

**Files:**
- Create: `src/ui/src/hooks/useAgents.ts`

- [ ] **Step 1: Create src/ui/src/hooks/useAgents.ts**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.js'
import type { Agent } from '../api.js'

export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: api.agents.list,
    refetchInterval: 5000,
  })
}

export function useAgent(id: string | undefined) {
  return useQuery({
    queryKey: ['agent', id],
    queryFn: () => api.agents.get(id!),
    enabled: !!id,
    refetchInterval: 5000,
  })
}

export function useSessions(agentId: string | undefined) {
  return useQuery({
    queryKey: ['sessions', agentId],
    queryFn: () => api.sessions.list(agentId!),
    enabled: !!agentId,
  })
}

export function useSessionLogs(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['logs', sessionId],
    queryFn: () => api.sessions.logs(sessionId!),
    enabled: !!sessionId,
  })
}

export function useActivity(limit = 100) {
  return useQuery({
    queryKey: ['activity'],
    queryFn: () => api.activity.list(limit),
    refetchInterval: 10000,
  })
}

export function useCreateAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.agents.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}

export function useUpdateAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Pick<Agent, 'name' | 'adapter' | 'workdir'>> }) =>
      api.agents.update(id, data),
    onSuccess: (_result, { id }) => {
      qc.invalidateQueries({ queryKey: ['agents'] })
      qc.invalidateQueries({ queryKey: ['agent', id] })
    },
  })
}

export function useStartAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.agents.start(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}

export function useStopAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.agents.stop(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/hooks/useAgents.ts
git commit -m "feat: React Query hooks for agents, sessions, logs, activity"
```

---

## Task 7: WebSocket context

**Files:**
- Create: `src/ui/src/hooks/useWebSocket.ts`

- [ ] **Step 1: Create src/ui/src/hooks/useWebSocket.ts**

```typescript
import React, { createContext, useContext, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'

interface WsEvent {
  type: string
  [key: string]: unknown
}

type WsHandler = (event: WsEvent) => void

interface WsContextValue {
  subscribe: (handler: WsHandler) => () => void
}

const WsContext = createContext<WsContextValue | null>(null)

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const handlersRef = useRef<Set<WsHandler>>(new Set())

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`)

    ws.onmessage = (evt) => {
      const event = JSON.parse(evt.data as string) as WsEvent
      if (event.type === 'agent:status') {
        queryClient.invalidateQueries({ queryKey: ['agents'] })
        queryClient.invalidateQueries({ queryKey: ['agent', event.agentId] })
      }
      if (event.type === 'agent:session-started' || event.type === 'agent:session-ended') {
        queryClient.invalidateQueries({ queryKey: ['sessions'] })
        queryClient.invalidateQueries({ queryKey: ['activity'] })
      }
      for (const handler of handlersRef.current) handler(event)
    }

    ws.onerror = console.error
    return () => ws.close()
  }, [queryClient])

  const subscribe = (handler: WsHandler) => {
    handlersRef.current.add(handler)
    return () => { handlersRef.current.delete(handler) }
  }

  return (
    <WsContext.Provider value={{ subscribe }}>
      {children}
    </WsContext.Provider>
  )
}

export function useWsEvent(handler: WsHandler) {
  const ctx = useContext(WsContext)
  if (!ctx) throw new Error('useWsEvent must be used inside WebSocketProvider')
  // handler should be wrapped in useCallback by the caller to avoid infinite re-subscriptions
  useEffect(() => ctx.subscribe(handler), [ctx, handler])
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/hooks/useWebSocket.ts
git commit -m "feat: WebSocket context with React Query cache invalidation"
```

---

## Task 8: LogViewer redesign

**Files:**
- Modify: `src/ui/src/components/LogViewer.tsx`

- [ ] **Step 1: Replace LogViewer.tsx with hybrid-style implementation**

```typescript
import React, { useEffect, useRef } from 'react'
import type { LogEntry } from '../api.js'

function isToolLine(message: string): boolean {
  return /^(●|❯|→|>\s|\[tool\]|Reading |Writing |Editing |Running |Bash |Tool )/.test(message)
}

interface Props {
  logs: LogEntry[]
  isLive?: boolean
}

export function LogViewer({ logs, isLive = false }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs.length])

  if (logs.length === 0) {
    return (
      <div style={{ padding: 16, color: '#6b7280', fontFamily: 'monospace', fontSize: 12, background: '#0a0c12', flex: 1 }}>
        {isLive ? 'Waiting for output...' : 'No logs for this session.'}
      </div>
    )
  }

  return (
    <div style={{
      flex: 1, overflowY: 'auto', fontFamily: 'monospace', fontSize: 12,
      background: '#0a0c12', padding: '10px 12px',
    }}>
      {logs.map(log => {
        const isTool = isToolLine(log.message)
        const msgColor = log.level === 'error' ? '#ef4444'
          : log.level === 'warn' ? '#fbbf24'
          : log.level === 'debug' ? '#6b7280'
          : isTool ? '#a78bfa'
          : '#9ca3af'

        return (
          <div
            key={log.id}
            style={{
              display: 'flex',
              gap: 10,
              padding: '1px 4px',
              borderRadius: 3,
              marginBottom: 1,
              background: isTool ? '#1a1230' : 'transparent',
            }}
          >
            <span style={{ color: '#4b5563', flexShrink: 0, userSelect: 'none' }}>
              {new Date(log.timestamp).toLocaleTimeString('en-US', { hour12: false })}
            </span>
            <span style={{ color: msgColor, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {log.message}
            </span>
          </div>
        )
      })}
      {isLive && (
        <div style={{ display: 'flex', gap: 10, padding: '1px 4px' }}>
          <span style={{ color: '#4b5563' }}>
            {new Date().toLocaleTimeString('en-US', { hour12: false })}
          </span>
          <span style={{ color: '#6366f1', animation: 'blink 1s step-end infinite' }}>▌</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/LogViewer.tsx
git commit -m "feat: LogViewer hybrid style with tool highlighting and timestamps"
```

---

## Task 9: AgentList (routing variant)

**Files:**
- Modify: `src/ui/src/components/AgentList.tsx`

- [ ] **Step 1: Replace AgentList.tsx with routing variant**

```typescript
import React from 'react'
import { NavLink } from 'react-router-dom'
import { StatusDot } from './StatusDot.js'
import type { Agent } from '../api.js'

interface Props {
  agents: Agent[]
  onStart: (id: string) => void
  onStop: (id: string) => void
}

export function AgentList({ agents, onStart, onStop }: Props) {
  if (agents.length === 0) {
    return (
      <div style={{ padding: '12px 12px', fontSize: 12, color: '#6b7280' }}>
        No agents yet.
      </div>
    )
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '4px 6px' }}>
      {agents.map(agent => (
        <NavLink
          key={agent.id}
          to={`/agents/${agent.id}`}
          style={({ isActive }) => ({
            display: 'block',
            padding: '7px 8px',
            borderRadius: 6,
            marginBottom: 2,
            textDecoration: 'none',
            background: isActive ? '#1e2133' : 'transparent',
            borderLeft: `2px solid ${isActive ? '#6366f1' : 'transparent'}`,
          })}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <StatusDot status={agent.status} />
            <span style={{
              fontSize: 12, color: '#e5e7eb', fontWeight: 500,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
            }}>
              {agent.name}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 }}>
            <span style={{ fontSize: 10, color: '#6b7280', paddingLeft: 14 }}>{agent.adapter}</span>
            {agent.status !== 'running' ? (
              <button
                onClick={e => { e.preventDefault(); onStart(agent.id) }}
                style={{ fontSize: 9, padding: '1px 6px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
              >
                Start
              </button>
            ) : (
              <button
                onClick={e => { e.preventDefault(); onStop(agent.id) }}
                style={{ fontSize: 9, padding: '1px 6px', borderRadius: 3, border: '1px solid #991b1b', color: '#f87171', background: 'none', cursor: 'pointer' }}
              >
                Stop
              </button>
            )}
          </div>
        </NavLink>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/AgentList.tsx
git commit -m "feat: AgentList with NavLink routing and dark theme"
```

---

## Task 10: SessionList

**Files:**
- Create: `src/ui/src/components/SessionList.tsx`

- [ ] **Step 1: Create src/ui/src/components/SessionList.tsx**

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
            display: 'flex', alignItems: 'center', gap: 10,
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
git commit -m "feat: SessionList component for agent session history"
```

---

## Task 11: AgentConfigPanel

**Files:**
- Create: `src/ui/src/components/AgentConfigPanel.tsx`

- [ ] **Step 1: Create src/ui/src/components/AgentConfigPanel.tsx**

```typescript
import React, { useState, useEffect } from 'react'
import { useUpdateAgent } from '../hooks/useAgents.js'
import type { Agent } from '../api.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

export function AgentConfigPanel({ agent }: { agent: Agent }) {
  const [name, setName] = useState(agent.name)
  const [adapter, setAdapter] = useState(agent.adapter)
  const [workdir, setWorkdir] = useState(agent.workdir)
  const updateAgent = useUpdateAgent()

  useEffect(() => {
    setName(agent.name)
    setAdapter(agent.adapter)
    setWorkdir(agent.workdir)
  }, [agent.id])

  const isDirty = name !== agent.name || adapter !== agent.adapter || workdir !== agent.workdir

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
      <div>
        <label style={labelStyle}>Agent ID</label>
        <div style={{ fontSize: 11, color: '#6b7280', fontFamily: 'monospace' }}>{agent.id}</div>
      </div>
      {isDirty && (
        <button
          onClick={() => updateAgent.mutate({ id: agent.id, data: { name, adapter, workdir } })}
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
git commit -m "feat: AgentConfigPanel for editing agent name/adapter/workdir"
```

---

## Task 12: AgentDetail

**Files:**
- Create: `src/ui/src/components/AgentDetail.tsx`

- [ ] **Step 1: Create src/ui/src/components/AgentDetail.tsx**

```typescript
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { useAgent, useSessions, useSessionLogs, useStartAgent, useStopAgent } from '../hooks/useAgents.js'
import { useWsEvent } from '../hooks/useWebSocket.js'
import { LogViewer } from './LogViewer.js'
import { SessionList } from './SessionList.js'
import { AgentConfigPanel } from './AgentConfigPanel.js'
import { StatusDot } from './StatusDot.js'
import type { LogEntry } from '../api.js'

type Tab = 'log' | 'sessions' | 'config'

export function AgentDetail() {
  const { id } = useParams<{ id: string }>()
  const { data: agent } = useAgent(id)
  const { data: sessions = [] } = useSessions(id)
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()

  const [tab, setTab] = useState<Tab>('log')
  const [liveLogs, setLiveLogs] = useState<LogEntry[]>([])
  const logCounterRef = useRef(0)

  // Reset when selected agent changes
  useEffect(() => {
    setTab('log')
    setLiveLogs([])
    logCounterRef.current = 0
  }, [id])

  const handleWsEvent = useCallback((event: { type: string; [key: string]: unknown }) => {
    if (String(event.agentId) !== id) return
    if (event.type === 'agent:log') {
      const entry: LogEntry = {
        id: logCounterRef.current++,
        sessionId: String(event.sessionId ?? ''),
        level: event.level as LogEntry['level'],
        message: event.message as string,
        timestamp: event.timestamp as string,
      }
      setLiveLogs(prev => [...prev, entry])
    }
    if (event.type === 'agent:session-started') {
      setLiveLogs([])
      logCounterRef.current = 0
    }
  }, [id])

  useWsEvent(handleWsEvent)

  // For stopped agents, show logs from the most recent session
  const mostRecentSession = agent?.status !== 'running' ? sessions[0] : undefined
  const { data: historicalLogs = [] } = useSessionLogs(mostRecentSession?.id)
  const displayLogs = agent?.status === 'running' ? liveLogs : historicalLogs

  if (!agent) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 13 }}>
        Select an agent from the list
      </div>
    )
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'log', label: 'Live Log' },
    { key: 'sessions', label: 'Sessions' },
    { key: 'config', label: 'Config' },
  ]

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        padding: '10px 16px', borderBottom: '1px solid #1f2937',
        display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
      }}>
        <StatusDot status={agent.status} />
        <span style={{ fontSize: 14, fontWeight: 600, color: '#f9fafb' }}>{agent.name}</span>
        <span style={{ fontSize: 10, color: '#6b7280', background: '#1a1d27', padding: '2px 6px', borderRadius: 3 }}>
          {agent.adapter}
        </span>
        {agent.status === 'running' && (
          <span style={{ fontSize: 9, background: '#14532d', color: '#4ade80', padding: '2px 6px', borderRadius: 3 }}>
            running
          </span>
        )}
        <div style={{ flex: 1 }} />
        {agent.status !== 'running' ? (
          <button
            onClick={() => startAgent.mutate(id!)}
            disabled={startAgent.isPending}
            style={{ fontSize: 11, padding: '5px 12px', borderRadius: 4, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer' }}
          >
            {startAgent.isPending ? 'Starting...' : 'Start'}
          </button>
        ) : (
          <button
            onClick={() => stopAgent.mutate(id!)}
            disabled={stopAgent.isPending}
            style={{ fontSize: 11, padding: '5px 12px', borderRadius: 4, border: 'none', background: '#7f1d1d', color: '#fca5a5', cursor: 'pointer' }}
          >
            {stopAgent.isPending ? 'Stopping...' : 'Stop'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #1f2937', padding: '0 12px', flexShrink: 0 }}>
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              padding: '7px 10px', fontSize: 11, background: 'none', border: 'none', cursor: 'pointer',
              color: tab === key ? '#a78bfa' : '#6b7280',
              borderBottom: tab === key ? '2px solid #6366f1' : '2px solid transparent',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {tab === 'log' && <LogViewer logs={displayLogs} isLive={agent.status === 'running'} />}
        {tab === 'sessions' && <SessionList agentId={id!} />}
        {tab === 'config' && <AgentConfigPanel agent={agent} />}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/AgentDetail.tsx
git commit -m "feat: AgentDetail panel with Live Log / Sessions / Config tabs"
```

---

## Task 13: ActivityFeed

**Files:**
- Create: `src/ui/src/components/ActivityFeed.tsx`

- [ ] **Step 1: Create src/ui/src/components/ActivityFeed.tsx**

```typescript
import React from 'react'
import { useActivity } from '../hooks/useAgents.js'
import type { ActivityEvent } from '../api.js'

function describeEvent(event: ActivityEvent): { text: string; color: string } {
  switch (event.type) {
    case 'session_started': return { text: 'started a session', color: '#60a5fa' }
    case 'session_ended':   return { text: 'session completed', color: '#22c55e' }
    case 'session_failed':  return { text: 'session failed', color: '#ef4444' }
    default:                return { text: 'event', color: '#9ca3af' }
  }
}

export function ActivityFeed({ limit = 50 }: { limit?: number }) {
  const { data: events = [] } = useActivity(limit)

  if (events.length === 0) {
    return <div style={{ fontSize: 12, color: '#6b7280' }}>No activity yet.</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {events.map(event => {
        const { text, color } = describeEvent(event)
        return (
          <div key={event.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 11 }}>
            <span style={{ color: '#4b5563', flexShrink: 0, whiteSpace: 'nowrap' }}>
              {new Date(event.timestamp).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' })}
            </span>
            <span style={{ color: '#9ca3af' }}>
              <span style={{ color }}>{event.agentName}</span>{' '}{text}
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
git add src/ui/src/components/ActivityFeed.tsx
git commit -m "feat: ActivityFeed component"
```

---

## Task 14: NewAgentModal

**Files:**
- Create: `src/ui/src/components/NewAgentModal.tsx`

- [ ] **Step 1: Create src/ui/src/components/NewAgentModal.tsx**

```typescript
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCreateAgent } from '../hooks/useAgents.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

export function NewAgentModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [adapter, setAdapter] = useState('claude-local')
  const [workdir, setWorkdir] = useState('')
  const create = useCreateAgent()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const agent = await create.mutateAsync({ name, adapter, workdir })
    navigate(`/agents/${agent.id}`)
    onClose()
  }

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '8px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 13, outline: 'none',
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
      onClick={onClose}
    >
      <form
        style={{ background: '#1a1d27', border: '1px solid #374151', borderRadius: 10, padding: 24, width: 380, display: 'flex', flexDirection: 'column', gap: 16 }}
        onClick={e => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div style={{ fontSize: 15, fontWeight: 600, color: '#f9fafb' }}>New Agent</div>

        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Name</label>
          <input required value={name} onChange={e => setName(e.target.value)} placeholder="my-agent" style={fieldStyle} />
        </div>
        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Adapter</label>
          <select value={adapter} onChange={e => setAdapter(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
            {ADAPTERS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Working Directory</label>
          <input required value={workdir} onChange={e => setWorkdir(e.target.value)} placeholder="/home/user/projects/myapp" style={fieldStyle} />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" onClick={onClose}
            style={{ padding: '7px 14px', borderRadius: 5, border: '1px solid #374151', background: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 12 }}>
            Cancel
          </button>
          <button type="submit" disabled={create.isPending}
            style={{ padding: '7px 14px', borderRadius: 5, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 12 }}>
            {create.isPending ? 'Creating...' : 'Create Agent'}
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/components/NewAgentModal.tsx
git commit -m "feat: NewAgentModal"
```

---

## Task 15: Shell + App.tsx routing setup

**Files:**
- Create: `src/ui/src/layout/Shell.tsx`
- Modify: `src/ui/src/App.tsx`

- [ ] **Step 1: Create src/ui/src/layout/Shell.tsx**

Create the `src/ui/src/layout/` directory first, then the file:

```typescript
import React from 'react'
import { Outlet, NavLink } from 'react-router-dom'
import { WebSocketProvider } from '../hooks/useWebSocket.js'

function NavIcon({ to, title, children }: { to: string; title: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      title={title}
      style={({ isActive }) => ({
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 36, height: 36, borderRadius: 8, textDecoration: 'none',
        background: isActive ? '#6366f1' : 'transparent',
        color: isActive ? '#fff' : '#6b7280',
        fontSize: 18, flexShrink: 0,
        transition: 'background .12s',
      })}
    >
      {children}
    </NavLink>
  )
}

export function Shell() {
  return (
    <WebSocketProvider>
      <div style={{ display: 'flex', height: '100vh', background: '#0f1117', overflow: 'hidden' }}>
        {/* Icon sidebar */}
        <aside style={{
          width: 52, background: '#111827', display: 'flex', flexDirection: 'column',
          alignItems: 'center', padding: '12px 0', gap: 4,
          borderRight: '1px solid #1f2937', flexShrink: 0,
        }}>
          <div style={{
            width: 32, height: 32, background: '#6366f1', borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 12, fontSize: 16, color: '#fff', fontWeight: 700, userSelect: 'none',
          }}>
            ⬡
          </div>
          <NavIcon to="/dashboard" title="Dashboard">⊞</NavIcon>
          <NavIcon to="/agents" title="Agents">◉</NavIcon>
          <NavIcon to="/activity" title="Activity">≡</NavIcon>
          <div style={{ flex: 1 }} />
          <NavIcon to="/settings" title="Settings">⚙</NavIcon>
        </aside>

        {/* Page content — overflow:hidden so each page controls its own scrolling */}
        <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </main>
      </div>
    </WebSocketProvider>
  )
}
```

- [ ] **Step 2: Replace App.tsx with RouterProvider + route tree**

```typescript
import React from 'react'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Shell } from './layout/Shell.js'
import { Dashboard } from './pages/Dashboard.js'
import { Agents } from './pages/Agents.js'
import { Activity } from './pages/Activity.js'
import { Settings } from './pages/Settings.js'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 2000 } },
})

const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'agents', element: <Agents /> },
      { path: 'agents/:id', element: <Agents /> },
      { path: 'activity', element: <Activity /> },
      { path: 'settings', element: <Settings /> },
    ],
  },
])

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/ui/src/layout/Shell.tsx src/ui/src/App.tsx
git commit -m "feat: Shell layout with icon sidebar and React Router setup"
```

---

## Task 16: Dashboard page

**Files:**
- Create: `src/ui/src/pages/Dashboard.tsx`

- [ ] **Step 1: Create src/ui/src/pages/Dashboard.tsx**

```typescript
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { MetricCard } from '../components/MetricCard.js'
import { StatusDot } from '../components/StatusDot.js'
import { ActivityFeed } from '../components/ActivityFeed.js'
import { NewAgentModal } from '../components/NewAgentModal.js'
import { useAgents, useStartAgent, useStopAgent } from '../hooks/useAgents.js'

export function Dashboard() {
  const { data: agents = [] } = useAgents()
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()
  const [showModal, setShowModal] = useState(false)

  const running = agents.filter(a => a.status === 'running').length
  const idle = agents.filter(a => a.status === 'idle' || a.status === 'stopped').length
  const errored = agents.filter(a => a.status === 'error').length

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb' }}>Dashboard</h1>
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>
            {agents.length} agent{agents.length !== 1 ? 's' : ''} registered
          </div>
        </div>
        <button
          onClick={() => setShowModal(true)}
          style={{ background: '#4f46e5', color: '#fff', border: 'none', borderRadius: 6, padding: '7px 14px', fontSize: 12, cursor: 'pointer' }}
        >
          + New Agent
        </button>
      </div>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        <MetricCard label="Running" value={running} color="#22c55e" />
        <MetricCard label="Idle" value={idle} color="#9ca3af" />
        <MetricCard label="Error" value={errored} color="#ef4444" />
      </div>

      {/* Agents + Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Agents</div>
          {agents.length === 0 && <div style={{ color: '#6b7280', fontSize: 12 }}>No agents yet. Create one to get started.</div>}
          {agents.map((agent, i) => (
            <div key={agent.id} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '7px 0',
              borderBottom: i < agents.length - 1 ? '1px solid #1f2937' : 'none',
            }}>
              <StatusDot status={agent.status} />
              <Link to={`/agents/${agent.id}`} style={{ flex: 1, color: '#e5e7eb', fontSize: 12, textDecoration: 'none' }}>
                {agent.name}
              </Link>
              <span style={{ fontSize: 10, color: '#6b7280' }}>{agent.adapter}</span>
              {agent.status !== 'running' ? (
                <button
                  onClick={() => startAgent.mutate(agent.id)}
                  style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
                >
                  Start
                </button>
              ) : (
                <button
                  onClick={() => stopAgent.mutate(agent.id)}
                  style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3, border: '1px solid #991b1b', color: '#f87171', background: 'none', cursor: 'pointer' }}
                >
                  Stop
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Recent Activity</div>
          <ActivityFeed limit={50} />
        </div>
      </div>

      {showModal && <NewAgentModal onClose={() => setShowModal(false)} />}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/pages/Dashboard.tsx
git commit -m "feat: Dashboard page with metrics, agent list, activity feed"
```

---

## Task 17: Agents page

**Files:**
- Create: `src/ui/src/pages/Agents.tsx`

- [ ] **Step 1: Create src/ui/src/pages/Agents.tsx**

```typescript
import React, { useState } from 'react'
import { useParams } from 'react-router-dom'
import { AgentList } from '../components/AgentList.js'
import { AgentDetail } from '../components/AgentDetail.js'
import { NewAgentModal } from '../components/NewAgentModal.js'
import { useAgents, useStartAgent, useStopAgent } from '../hooks/useAgents.js'

export function Agents() {
  const { id } = useParams<{ id?: string }>()
  const { data: agents = [] } = useAgents()
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()
  const [showModal, setShowModal] = useState(false)

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
      {/* Left: agent list */}
      <div style={{ width: 220, borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{
          padding: '10px 12px', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', borderBottom: '1px solid #1f2937', flexShrink: 0,
        }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '.5px' }}>Agents</span>
          <button
            onClick={() => setShowModal(true)}
            style={{ fontSize: 10, padding: '2px 8px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
          >
            + New
          </button>
        </div>
        <AgentList
          agents={agents}
          onStart={agentId => startAgent.mutate(agentId)}
          onStop={agentId => stopAgent.mutate(agentId)}
        />
      </div>

      {/* Right: agent detail or empty state */}
      {id
        ? <AgentDetail />
        : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 13 }}>
            Select an agent
          </div>
        )
      }

      {showModal && <NewAgentModal onClose={() => setShowModal(false)} />}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/src/pages/Agents.tsx
git commit -m "feat: Agents page with master-detail layout"
```

---

## Task 18: Activity + Settings pages

**Files:**
- Create: `src/ui/src/pages/Activity.tsx`
- Create: `src/ui/src/pages/Settings.tsx`

- [ ] **Step 1: Create src/ui/src/pages/Activity.tsx**

```typescript
import React from 'react'
import { ActivityFeed } from '../components/ActivityFeed.js'

export function Activity() {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Activity</h1>
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
        <ActivityFeed limit={200} />
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create src/ui/src/pages/Settings.tsx**

```typescript
import React from 'react'

export function Settings() {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Settings</h1>
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 13 }}>
          <div>
            <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 8 }}>Server</div>
            <div style={{ display: 'flex', gap: 12, color: '#9ca3af' }}>
              <span style={{ width: 80, flexShrink: 0 }}>URL</span>
              <code style={{ color: '#e5e7eb', fontFamily: 'monospace' }}>{window.location.origin}</code>
            </div>
          </div>
          <div style={{ borderTop: '1px solid #1f2937', paddingTop: 16 }}>
            <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 8 }}>Auth</div>
            <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>
              Set <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_SECRET</code> and{' '}
              <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_URL</code>{' '}
              in your environment or <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>.env</code> file, then restart the server.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Run the dev server and verify the full UI**

In terminal 1:
```bash
npm run dev
```

In terminal 2 (runs both concurrently from Task 1 setup — already wired):
```
# npm run dev starts both server + vite now
```

Open `http://localhost:5173` and verify:
- Icon sidebar shows and navigation between pages works
- Dashboard shows metric cards and agent/activity panels
- Agents page shows master-detail layout; clicking an agent loads the detail panel with tabs
- Live Log tab streams output when agent is running
- Sessions tab lists past runs
- Config tab shows editable fields; Save button appears when dirty
- Activity page shows event list
- Settings page renders

- [ ] **Step 4: Commit**

```bash
git add src/ui/src/pages/Activity.tsx src/ui/src/pages/Settings.tsx
git commit -m "feat: Activity and Settings pages"
```

---

## Task 19: Final typecheck + push

**Files:** none

- [ ] **Step 1: Run full typecheck**

```bash
npm run typecheck
```

Expected: no errors. If there are errors, fix them before proceeding.

- [ ] **Step 2: Run tests**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 3: Push to origin**

```bash
git push
```
