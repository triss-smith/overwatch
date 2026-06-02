import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { useAgent, useSessions, useSessionLogs, useStartAgent, useStopAgent } from '../hooks/useAgents.js'
import { useWsEvent } from '../hooks/useWebSocket.js'
import { LogViewer } from './LogViewer.js'
import { SessionList } from './SessionList.js'
import { AgentConfigPanel } from './AgentConfigPanel.js'
import { StatusDot } from './StatusDot.js'
import type { LogEntry } from '../api.js'

type Tab = 'log' | 'sessions' | 'config'

export function AgentDetail() {
  const { id } = useParams<{ id: string }>()
  const { data: agent } = useAgent(id)
  const { data: sessions = [] } = useSessions(id)
  const startAgent = useStartAgent()
  const stopAgent = useStopAgent()

  const [tab, setTab] = useState<Tab>('log')
  const [liveLogs, setLiveLogs] = useState<LogEntry[]>([])
  const logCounterRef = useRef(0)

  // Reset when selected agent changes
  useEffect(() => {
    setTab('log')
    setLiveLogs([])
    logCounterRef.current = 0
  }, [id])

  const handleWsEvent = useCallback((event: { type: string; [key: string]: unknown }) => {
    if (String(event.agentId) !== id) return
    if (event.type === 'agent:log') {
      const entry: LogEntry = {
        id: logCounterRef.current++,
        sessionId: String(event.sessionId ?? ''),
        level: event.level as LogEntry['level'],
        message: event.message as string,
        timestamp: event.timestamp as string,
      }
      setLiveLogs(prev => [...prev, entry])
    }
    if (event.type === 'agent:session-started') {
      setLiveLogs([])
      logCounterRef.current = 0
    }
  }, [id])

  useWsEvent(handleWsEvent)

  // For stopped agents, show logs from the most recent session
  const mostRecentSession = agent?.status !== 'running' ? sessions[0] : undefined
  const { data: historicalLogs = [] } = useSessionLogs(mostRecentSession?.id)
  const displayLogs = agent?.status === 'running' ? liveLogs : historicalLogs

  if (!agent) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 13 }}>
        Select an agent from the list
      </div>
    )
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'log', label: 'Live Log' },
    { key: 'sessions', label: 'Sessions' },
    { key: 'config', label: 'Config' },
  ]

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        padding: '10px 16px', borderBottom: '1px solid #1f2937',
        display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
      }}>
        <StatusDot status={agent.status} />
        <span style={{ fontSize: 14, fontWeight: 600, color: '#f9fafb' }}>{agent.name}</span>
        <span style={{ fontSize: 10, color: '#6b7280', background: '#1a1d27', padding: '2px 6px', borderRadius: 3 }}>
          {agent.adapter}
        </span>
        {agent.status === 'running' && (
          <span style={{ fontSize: 9, background: '#14532d', color: '#4ade80', padding: '2px 6px', borderRadius: 3 }}>
            running
          </span>
        )}
        <div style={{ flex: 1 }} />
        {agent.status !== 'running' ? (
          <button
            onClick={() => startAgent.mutate(id!)}
            disabled={startAgent.isPending}
            style={{ fontSize: 11, padding: '5px 12px', borderRadius: 4, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer' }}
          >
            {startAgent.isPending ? 'Starting...' : 'Start'}
          </button>
        ) : (
          <button
            onClick={() => stopAgent.mutate(id!)}
            disabled={stopAgent.isPending}
            style={{ fontSize: 11, padding: '5px 12px', borderRadius: 4, border: 'none', background: '#7f1d1d', color: '#fca5a5', cursor: 'pointer' }}
          >
            {stopAgent.isPending ? 'Stopping...' : 'Stop'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #1f2937', padding: '0 12px', flexShrink: 0 }}>
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              padding: '7px 10px', fontSize: 11, background: 'none', border: 'none', cursor: 'pointer',
              color: tab === key ? '#a78bfa' : '#6b7280',
              borderBottom: tab === key ? '2px solid #6366f1' : '2px solid transparent',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {tab === 'log' && <LogViewer logs={displayLogs} isLive={agent.status === 'running'} />}
        {tab === 'sessions' && <SessionList agentId={id!} />}
        {tab === 'config' && <AgentConfigPanel agent={agent} />}
      </div>
    </div>
  )
}
