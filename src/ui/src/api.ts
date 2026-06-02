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
    saveConfig: (data: { apiKey?: string; teamId: string }): Promise<void> =>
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
