import { describe, it, expect } from 'vitest'
import { ClaudeLocalAdapter } from './claude-local.js'

describe('ClaudeLocalAdapter', () => {
  it('has the correct name', () => {
    expect(new ClaudeLocalAdapter().name).toBe('claude-local')
  })

  it('starts with idle status', () => {
    expect(new ClaudeLocalAdapter().status()).toBe('idle')
  })

  it('delivers log entries to registered handlers', () => {
    const adapter = new ClaudeLocalAdapter()
    const messages: string[] = []
    adapter.onLog((entry) => messages.push(entry.message))
    // Access the internal emit method for unit testing (intentional test-only access via as any)
    ;(adapter as any)._emitLog({ level: 'info', message: 'test line', timestamp: new Date() })
    expect(messages).toEqual(['test line'])
  })

  it('handles spawn error (missing binary) without crashing', async () => {
    const adapter = new ClaudeLocalAdapter()
    const errors: string[] = []
    adapter.onLog((entry) => { if (entry.level === 'error') errors.push(entry.message) })

    // Override spawnCommand to use a guaranteed-nonexistent binary
    ;(adapter as any).spawnCommand = () => ({ cmd: 'nonexistent-binary-xyz', args: [] })

    await adapter.start({ agentId: 'a1', sessionId: 's1', workdir: '/tmp' })
    // Give the error event time to fire
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(adapter.status()).toBe('error')
    expect(errors.length).toBeGreaterThan(0)
  })
})
