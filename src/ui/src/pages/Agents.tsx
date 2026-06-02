import React, { useState } from 'react'
import { useParams } from 'react-router-dom'
import { AgentList } from '../components/AgentList.js'
import { AgentDetail } from '../components/AgentDetail.js'
import { NewAgentModal } from '../components/NewAgentModal.js'
import { useAgents, useStartAgent, useStopAgent } from '../hooks/useAgents.js'

export function Agents() {
  const { id } = useParams<{ id?: string }>()
  const { data: agents = [] } = useAgents()
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()
  const [showModal, setShowModal] = useState(false)

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
      {/* Left: agent list */}
      <div style={{ width: 220, borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{
          padding: '10px 12px', display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', borderBottom: '1px solid #1f2937', flexShrink: 0,
        }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '.5px' }}>Agents</span>
          <button
            onClick={() => setShowModal(true)}
            style={{ fontSize: 10, padding: '2px 8px', borderRadius: 3, border: '1px solid #374151', color: '#9ca3af', background: 'none', cursor: 'pointer' }}
          >
            + New
          </button>
        </div>
        <AgentList
          agents={agents}
          onStart={agentId => startAgent.mutate(agentId)}
          onStop={agentId => stopAgent.mutate(agentId)}
        />
      </div>

      {/* Right: agent detail or empty state */}
      {id
        ? <AgentDetail />
        : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 13 }}>
            Select an agent
          </div>
        )
      }

      {showModal && <NewAgentModal onClose={() => setShowModal(false)} />}
    </div>
  )
}
