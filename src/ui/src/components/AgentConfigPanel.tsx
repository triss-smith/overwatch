import React, { useState, useEffect } from 'react'
import { useUpdateAgent } from '../hooks/useAgents.js'
import { useRunHeartbeat } from '../hooks/useLinear.js'
import type { Agent } from '../api.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

function describeCron(expr: string): string {
  const parts = expr.trim().split(/\s+/)
  // node-cron uses 6 fields (with seconds) or 5 fields (without)
  const [a, b, c] = parts.length === 6 ? parts.slice(1) : parts
  if (b === '*' && c === '*') {
    if (a.startsWith('*/')) return `every ${a.slice(2)} minutes`
    if (a === '*') return 'every minute'
  }
  if (a === '0' && c === '*') {
    if (b.startsWith('*/')) return `every ${b.slice(2)} hours`
  }
  if (a === '0' && b === '0' && c === '*') return 'once a day at midnight'
  return expr
}

export function AgentConfigPanel({ agent }: { agent: Agent }) {
  const [name, setName] = useState(agent.name)
  const [adapter, setAdapter] = useState(agent.adapter)
  const [workdir, setWorkdir] = useState(agent.workdir)
  const [schedule, setSchedule] = useState(agent.heartbeatSchedule ?? '')
  const updateAgent = useUpdateAgent()
  const runHeartbeat = useRunHeartbeat()

  useEffect(() => {
    setName(agent.name)
    setAdapter(agent.adapter)
    setWorkdir(agent.workdir)
    setSchedule(agent.heartbeatSchedule ?? '')
  }, [agent.id])

  const isDirty = name !== agent.name
    || adapter !== agent.adapter
    || workdir !== agent.workdir
    || schedule !== (agent.heartbeatSchedule ?? '')

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '7px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 12, outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    fontSize: 10, color: '#6b7280', marginBottom: 5,
    display: 'block', textTransform: 'uppercase', letterSpacing: '.5px',
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
      <div>
        <label style={labelStyle}>Name</label>
        <input value={name} onChange={e => setName(e.target.value)} style={fieldStyle} />
      </div>
      <div>
        <label style={labelStyle}>Adapter</label>
        <select value={adapter} onChange={e => setAdapter(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
          {ADAPTERS.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div>
        <label style={labelStyle}>Working Directory</label>
        <input value={workdir} onChange={e => setWorkdir(e.target.value)} style={fieldStyle} />
      </div>

      {/* Heartbeat section */}
      <div style={{ borderTop: '1px solid #1f2937', paddingTop: 14 }}>
        <label style={labelStyle}>Heartbeat Schedule</label>
        <input
          value={schedule}
          onChange={e => setSchedule(e.target.value)}
          placeholder="0 */30 * * * * (every 30 min) — leave blank to disable"
          style={fieldStyle}
        />
        {schedule && (
          <div style={{ fontSize: 10, color: '#6b7280', marginTop: 4 }}>
            {describeCron(schedule)}
          </div>
        )}
        <button
          onClick={() => runHeartbeat.mutate(agent.id)}
          disabled={runHeartbeat.isPending}
          style={{
            marginTop: 8, padding: '4px 10px', borderRadius: 4,
            border: '1px solid #374151', background: 'none', color: '#9ca3af',
            cursor: 'pointer', fontSize: 11,
          }}
        >
          {runHeartbeat.isPending ? 'Running...' : 'Run now'}
        </button>
      </div>

      <div>
        <label style={labelStyle}>Agent ID</label>
        <div style={{ fontSize: 11, color: '#6b7280', fontFamily: 'monospace' }}>{agent.id}</div>
      </div>

      {isDirty && (
        <button
          onClick={() => updateAgent.mutate({
            id: agent.id,
            data: { name, adapter, workdir, heartbeatSchedule: schedule || null },
          })}
          disabled={updateAgent.isPending}
          style={{
            padding: '7px 14px', borderRadius: 5, border: 'none',
            background: '#4f46e5', color: '#fff', fontSize: 12,
            cursor: 'pointer', alignSelf: 'flex-start',
          }}
        >
          {updateAgent.isPending ? 'Saving...' : 'Save Changes'}
        </button>
      )}
    </div>
  )
}
