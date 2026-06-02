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
