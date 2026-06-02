import React, { useEffect, useState, useCallback } from 'react'
import { AgentList } from './components/AgentList.js'
import { LogViewer } from './components/LogViewer.js'
import { api } from './api.js'
import type { Agent, LogEntry } from './api.js'

export function App() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [activeSession, setActiveSession] = useState<string | null>(null)

  const loadAgents = useCallback(async () => {
    const data = await api.agents.list()
    setAgents(data)
  }, [])

  useEffect(() => {
    loadAgents()
  }, [loadAgents])

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`)
    ws.onmessage = (evt) => {
      const event = JSON.parse(evt.data as string)
      if (event.type === 'agent:status') {
        setAgents(prev => prev.map(a => a.id === event.agentId ? { ...a, status: event.status } : a))
      }
      if (event.type === 'agent:log' && event.agentId === selectedId) {
        setLogs(prev => [...prev, { id: Date.now(), sessionId: activeSession ?? '', level: event.level, message: event.message, timestamp: event.timestamp }])
      }
    }
    return () => ws.close()
  }, [selectedId, activeSession])

  const handleSelect = async (id: string) => {
    setSelectedId(id)
    setLogs([])
  }

  const handleStart = async (id: string) => {
    const { sessionId } = await api.agents.start(id)
    setActiveSession(sessionId)
    setSelectedId(id)
    setLogs([])
    await loadAgents()
  }

  const handleStop = async (id: string) => {
    await api.agents.stop(id)
    await loadAgents()
  }

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <AgentList
        agents={agents}
        selectedId={selectedId}
        onSelect={handleSelect}
        onStart={handleStart}
        onStop={handleStop}
      />
      <LogViewer logs={logs} />
    </div>
  )
}
