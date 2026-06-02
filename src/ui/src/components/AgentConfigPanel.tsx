import React, { useState, useEffect } from 'react'
import { useUpdateAgent } from '../hooks/useAgents.js'
import type { Agent } from '../api.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

export function AgentConfigPanel({ agent }: { agent: Agent }) {
  const [name, setName] = useState(agent.name)
  const [adapter, setAdapter] = useState(agent.adapter)
  const [workdir, setWorkdir] = useState(agent.workdir)
  const updateAgent = useUpdateAgent()

  useEffect(() => {
    setName(agent.name)
    setAdapter(agent.adapter)
    setWorkdir(agent.workdir)
  }, [agent.id])

  const isDirty = name !== agent.name || adapter !== agent.adapter || workdir !== agent.workdir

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
      <div>
        <label style={labelStyle}>Agent ID</label>
        <div style={{ fontSize: 11, color: '#6b7280', fontFamily: 'monospace' }}>{agent.id}</div>
      </div>
      {isDirty && (
        <button
          onClick={() => updateAgent.mutate({ id: agent.id, data: { name, adapter, workdir } })}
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
