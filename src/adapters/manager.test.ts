import { describe, it, expect } from 'vitest'
import { AdapterManager } from './manager.js'
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

function makeMockAdapter(name: string): Adapter & { _logHandlers?: Array<(e: LogEntry) => void> } {
  let _status: AdapterStatus = 'idle'
  const _logHandlers: Array<(e: LogEntry) => void> = []
  const adapter: any = {
    name,
    async start(_: AdapterConfig) { _status = 'running' },
    async stop() { _status = 'stopped' },
    status() { return _status },
    onLog(h: (e: LogEntry) => void) { _logHandlers.push(h) },
    _logHandlers,
  }
  return adapter
}

describe('AdapterManager', () => {
  it('registers and detects adapters by name', () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    expect(m.has('claude-local')).toBe(true)
    expect(m.has('unknown')).toBe(false)
  })

  it('starts an adapter and tracks status by agentId', async () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    expect(m.statusOf('agent-1')).toBe('running')
  })

  it('stops a running adapter', async () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    await m.stop('agent-1')
    expect(m.statusOf('agent-1')).toBe('idle')
  })

  it('throws when starting with an unknown adapter name', async () => {
    const m = new AdapterManager()
    await expect(
      m.start('agent-1', 'no-such-adapter', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    ).rejects.toThrow('Unknown adapter: no-such-adapter')
  })

  it('returns idle for unknown agentId', () => {
    const m = new AdapterManager()
    expect(m.statusOf('never-started')).toBe('idle')
  })

  it('throws when starting an agent that is already running', async () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    await expect(
      m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's2', workdir: '/tmp' })
    ).rejects.toThrow('Agent agent-1 is already running')
  })

  it('forwards log entries to registered onLog handlers', async () => {
    const m = new AdapterManager()
    const adapter = makeMockAdapter('claude-local')
    m.register('claude-local', () => adapter)
    const received: string[] = []
    m.onLog((_agentId, entry) => received.push(entry.message))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    // Manually trigger log (adapter is a mock with no real subprocess)
    const logHandler = (adapter as any)._logHandlers?.[0]
    if (logHandler) logHandler({ level: 'info', message: 'hello', timestamp: new Date() })
    expect(received).toContain('hello')
  })
})
