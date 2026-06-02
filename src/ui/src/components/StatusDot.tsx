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
