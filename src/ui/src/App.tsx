import React, { useEffect, useState, useCallback, useRef } from 'react'
import { AgentList } from './components/AgentList.js'
import { LogViewer } from './components/LogViewer.js'
import { api } from './api.js'
import type { Agent, LogEntry } from './api.js'

export function App() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [activeSession, setActiveSession] = useState<string | null>(null)

  // Refs so the WebSocket handler can read current values without being re-created
  const selectedIdRef = useRef<string | null>(null)
  const activeSessionRef = useRef<string | null>(null)
  const logCounterRef = useRef(0)

  // Keep refs in sync
  useEffect(() => { selectedIdRef.current = selectedId }, [selectedId])
  useEffect(() => { activeSessionRef.current = activeSession }, [activeSession])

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
      if (event.type === 'agent:log' && event.agentId === selectedIdRef.current) {
        setLogs(prev => [...prev, {
          id: logCounterRef.current++,
          sessionId: activeSessionRef.current ?? '',
          level: event.level,
          message: event.message,
          timestamp: event.timestamp
        }])
      }
    }
    ws.onerror = console.error
    return () => ws.close()
  }, []) // Open once, use refs inside

  const handleSelect = async (id: string) => {
    setSelectedId(id)
    setActiveSession(null)  // Fix 3: clear session when switching agents
    setLogs([])
  }

  const handleStart = async (id: string) => {
    const result = await api.agents.start(id)
    if (!result) return
    setActiveSession(result.sessionId)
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
