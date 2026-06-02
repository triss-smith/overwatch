import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCreateAgent } from '../hooks/useAgents.js'

const ADAPTERS = ['claude-local', 'codex-local', 'gemini-local', 'cursor-local', 'opencode-local']

export function NewAgentModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [adapter, setAdapter] = useState('claude-local')
  const [workdir, setWorkdir] = useState('')
  const create = useCreateAgent()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const agent = await create.mutateAsync({ name, adapter, workdir })
    navigate(`/agents/${agent.id}`)
    onClose()
  }

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '8px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 13, outline: 'none',
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
      onClick={onClose}
    >
      <form
        style={{ background: '#1a1d27', border: '1px solid #374151', borderRadius: 10, padding: 24, width: 380, display: 'flex', flexDirection: 'column', gap: 16 }}
        onClick={e => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div style={{ fontSize: 15, fontWeight: 600, color: '#f9fafb' }}>New Agent</div>

        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Name</label>
          <input required value={name} onChange={e => setName(e.target.value)} placeholder="my-agent" style={fieldStyle} />
        </div>
        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Adapter</label>
          <select value={adapter} onChange={e => setAdapter(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
            {ADAPTERS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 5 }}>Working Directory</label>
          <input required value={workdir} onChange={e => setWorkdir(e.target.value)} placeholder="/home/user/projects/myapp" style={fieldStyle} />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" onClick={onClose}
            style={{ padding: '7px 14px', borderRadius: 5, border: '1px solid #374151', background: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 12 }}>
            Cancel
          </button>
          <button type="submit" disabled={create.isPending}
            style={{ padding: '7px 14px', borderRadius: 5, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 12 }}>
            {create.isPending ? 'Creating...' : 'Create Agent'}
          </button>
        </div>
      </form>
    </div>
  )
}
