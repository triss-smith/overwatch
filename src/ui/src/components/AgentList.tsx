import React from 'react'
import type { Agent } from '../api.js'

const STATUS_COLOR: Record<Agent['status'], string> = {
  idle: '#6b7280',
  running: '#16a34a',
  stopped: '#2563eb',
  error: '#dc2626',
}

interface Props {
  agents: Agent[]
  selectedId: string | null
  onSelect: (id: string) => void
  onStart: (id: string) => void
  onStop: (id: string) => void
}

export function AgentList({ agents, selectedId, onSelect, onStart, onStop }: Props) {
  return (
    <div style={{ width: 260, borderRight: '1px solid #e5e7eb', padding: 16 }}>
      <h2 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: '#111827' }}>Agents</h2>
      {agents.length === 0 && <p style={{ color: '#9ca3af', fontSize: 13 }}>No agents registered.</p>}
      {agents.map(agent => (
        <div
          key={agent.id}
          onClick={() => onSelect(agent.id)}
          style={{
            padding: '10px 12px',
            marginBottom: 6,
            borderRadius: 6,
            cursor: 'pointer',
            background: selectedId === agent.id ? '#f3f4f6' : 'transparent',
            border: '1px solid ' + (selectedId === agent.id ? '#d1d5db' : 'transparent'),
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLOR[agent.status], flexShrink: 0 }} />
            <span style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {agent.name}
            </span>
          </div>
          <div style={{ marginTop: 4, fontSize: 12, color: '#6b7280' }}>{agent.adapter}</div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
            {agent.status !== 'running' && (
              <button
                onClick={e => { e.stopPropagation(); onStart(agent.id) }}
                style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, border: '1px solid #16a34a', color: '#16a34a', background: 'none', cursor: 'pointer' }}
              >
                Start
              </button>
            )}
            {agent.status === 'running' && (
              <button
                onClick={e => { e.stopPropagation(); onStop(agent.id) }}
                style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, border: '1px solid #dc2626', color: '#dc2626', background: 'none', cursor: 'pointer' }}
              >
                Stop
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
