import React, { createContext, useContext, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'

interface WsEvent {
  type: string
  [key: string]: unknown
}

type WsHandler = (event: WsEvent) => void

interface WsContextValue {
  subscribe: (handler: WsHandler) => () => void
}

const WsContext = createContext<WsContextValue | null>(null)

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const handlersRef = useRef<Set<WsHandler>>(new Set())

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`)

    ws.onmessage = (evt) => {
      const event = JSON.parse(evt.data as string) as WsEvent
      if (event.type === 'agent:status') {
        queryClient.invalidateQueries({ queryKey: ['agents'] })
        queryClient.invalidateQueries({ queryKey: ['agent', event.agentId] })
      }
      if (event.type === 'agent:session-started' || event.type === 'agent:session-ended') {
        queryClient.invalidateQueries({ queryKey: ['sessions'] })
        queryClient.invalidateQueries({ queryKey: ['activity'] })
      }
      for (const handler of handlersRef.current) handler(event)
    }

    ws.onerror = console.error
    return () => ws.close()
  }, [queryClient])

  const subscribe = (handler: WsHandler) => {
    handlersRef.current.add(handler)
    return () => { handlersRef.current.delete(handler) }
  }

  return (
    <WsContext.Provider value={{ subscribe }}>
      {children}
    </WsContext.Provider>
  )
}

export function useWsEvent(handler: WsHandler) {
  const ctx = useContext(WsContext)
  if (!ctx) throw new Error('useWsEvent must be used inside WebSocketProvider')
  // handler should be wrapped in useCallback by the caller to avoid infinite re-subscriptions
  useEffect(() => ctx.subscribe(handler), [ctx, handler])
}
