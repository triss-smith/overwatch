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
    // Access the internal emit method for unit testing
    ;(adapter as any)._emitLog({ level: 'info', message: 'test line', timestamp: new Date() })
    expect(messages).toEqual(['test line'])
  })
})
