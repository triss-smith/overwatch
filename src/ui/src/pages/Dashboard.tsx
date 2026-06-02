import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { MetricCard } from '../components/MetricCard.js'
import { StatusDot } from '../components/StatusDot.js'
import { ActivityFeed } from '../components/ActivityFeed.js'
import { NewAgentModal } from '../components/NewAgentModal.js'
import { useAgents, useStartAgent, useStopAgent } from '../hooks/useAgents.js'

export function Dashboard() {
  const { data: agents = [] } = useAgents()
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()
  const [showModal, setShowModal] = useState(false)

  const running = agents.filter(a => a.status === 'running').length
  const idle = agents.filter(a => a.status === 'idle' || a.status === 'stopped').length
  const errored = agents.filter(a => a.status === 'error').length

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb' }}>Dashboard</h1>
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>
            {agents.length} agent{agents.length !== 1 ? 's' : ''} registered
          </div>
        </div>
        <button
          onClick={() => setShowModal(true)}
          style={{ background: '#4f46e5', color: '#fff', border: 'none', borderRadius: 6, padding: '7px 14px', fontSize: 12, cursor: 'pointer' }}
        >
          + New Agent
        </button>
      </div>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        <MetricCard label="Running" value={running} color="#22c55e" />
        <MetricCard label="Idle" value={idle} color="#9ca3af" />
        <MetricCard label="Error" value={errored} color="#ef4444" />
      </div>

      {/* Agents + Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Agents</div>
          {agents.length === 0 && <div style={{ color: '#6b7280', fontSize: 12 }}>No agents yet. Create one to get started.</div>}
          {agents.map((agent, i) => (
            <div key={agent.id} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '7px 0',
              borderBottom: i < agents.length - 1 ? '1px solid #1f2937' : 'none',
            }}>
              <StatusDot status={agent.status} />
              <Link to={`/agents/${agent.id}`} style={{ flex: 1, color: '#e5e7eb', fontSize: 12, textDecoration: 'none' }}>
                {agent.name}
              </Link>
              <span style={{ fontSize: 10, color: '#6b7280' }}>{agent.adapter}</span>
              {agent.status !== 'running' ? (
                <button
                  onClick={() => startAgent.mutate(agent.id)}
                  style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
                >
                  Start
                </button>
              ) : (
                <button
                  onClick={() => stopAgent.mutate(agent.id)}
                  style={{ fontSize: 9, padding: '2px 7px', borderRadius: 3, border: '1px solid #991b1b', color: '#f87171', background: 'none', cursor: 'pointer' }}
                >
                  Stop
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Recent Activity</div>
          <ActivityFeed limit={50} />
        </div>
      </div>

      {showModal && <NewAgentModal onClose={() => setShowModal(false)} />}
    </div>
  )
}
