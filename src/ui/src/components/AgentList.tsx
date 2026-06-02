import React from 'react'
import { NavLink } from 'react-router-dom'
import { StatusDot } from './StatusDot.js'
import type { Agent } from '../api.js'

interface Props {
  agents: Agent[]
  onStart: (id: string) => void
  onStop: (id: string) => void
}

export function AgentList({ agents, onStart, onStop }: Props) {
  if (agents.length === 0) {
    return (
      <div style={{ padding: '12px 12px', fontSize: 12, color: '#6b7280' }}>
        No agents yet.
      </div>
    )
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '4px 6px' }}>
      {agents.map(agent => (
        <NavLink
          key={agent.id}
          to={`/agents/${agent.id}`}
          style={({ isActive }) => ({
            display: 'block',
            padding: '7px 8px',
            borderRadius: 6,
            marginBottom: 2,
            textDecoration: 'none',
            background: isActive ? '#1e2133' : 'transparent',
            borderLeft: `2px solid ${isActive ? '#6366f1' : 'transparent'}`,
          })}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <StatusDot status={agent.status} />
            <span style={{
              fontSize: 12, color: '#e5e7eb', fontWeight: 500,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
            }}>
              {agent.name}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 }}>
            <span style={{ fontSize: 10, color: '#6b7280', paddingLeft: 14 }}>{agent.adapter}</span>
            {agent.status !== 'running' ? (
              <button
                onClick={e => { e.preventDefault(); onStart(agent.id) }}
                style={{ fontSize: 9, padding: '1px 6px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
              >
                Start
              </button>
            ) : (
              <button
                onClick={e => { e.preventDefault(); onStop(agent.id) }}
                style={{ fontSize: 9, padding: '1px 6px', borderRadius: 3, border: '1px solid #991b1b', color: '#f87171', background: 'none', cursor: 'pointer' }}
              >
                Stop
              </button>
            )}
          </div>
        </NavLink>
      ))}
    </div>
  )
}
