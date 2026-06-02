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
