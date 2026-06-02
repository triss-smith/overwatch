export interface Agent {
  id: string
  name: string
  adapter: string
  status: 'idle' | 'running' | 'stopped' | 'error'
  workdir: string
}

export interface LogEntry {
  id: number
  sessionId: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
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
    start: (id: string): Promise<{ sessionId: string }> =>
      fetch(`${BASE}/agents/${id}/start`, { method: 'POST' }).then(checkOk).then(r => r.json()),
    stop: (id: string): Promise<void> =>
      fetch(`${BASE}/agents/${id}/stop`, { method: 'POST' }).then(checkOk).then(() => {}),
  },
  logs: {
    list: (sessionId: string): Promise<LogEntry[]> =>
      fetch(`${BASE}/logs?sessionId=${sessionId}`).then(checkOk).then(r => r.json()),
  },
}
