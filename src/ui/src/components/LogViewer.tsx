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
