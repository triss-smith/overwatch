import React, { useEffect, useRef } from 'react'
import type { LogEntry } from '../api.js'

const LEVEL_COLOR: Record<LogEntry['level'], string> = {
  info: '#374151',
  debug: '#6b7280',
  warn: '#d97706',
  error: '#dc2626',
}

interface Props {
  logs: LogEntry[]
}

export function LogViewer({ logs }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [logs])

  return (
    <div style={{ flex: 1, padding: 16, overflowY: 'auto', fontFamily: 'monospace', fontSize: 12, background: '#f9fafb' }}>
      {logs.length === 0 && <p style={{ color: '#9ca3af' }}>No logs yet. Start an agent to see output.</p>}
      {logs.map(log => (
        <div key={log.id} style={{ marginBottom: 2, display: 'flex', gap: 12 }}>
          <span style={{ color: '#9ca3af', flexShrink: 0 }}>{new Date(log.timestamp).toLocaleTimeString()}</span>
          <span style={{ color: LEVEL_COLOR[log.level], flexShrink: 0, width: 40 }}>{log.level}</span>
          <span style={{ color: '#111827', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{log.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
