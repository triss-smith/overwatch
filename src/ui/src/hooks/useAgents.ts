import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.js'
import type { Agent } from '../api.js'

export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: api.agents.list,
    refetchInterval: 5000,
  })
}

export function useAgent(id: string | undefined) {
  return useQuery({
    queryKey: ['agent', id],
    queryFn: () => api.agents.get(id!),
    enabled: !!id,
    refetchInterval: 5000,
  })
}

export function useSessions(agentId: string | undefined) {
  return useQuery({
    queryKey: ['sessions', agentId],
    queryFn: () => api.sessions.list(agentId!),
    enabled: !!agentId,
  })
}

export function useSessionLogs(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['logs', sessionId],
    queryFn: () => api.sessions.logs(sessionId!),
    enabled: !!sessionId,
  })
}

export function useActivity(limit = 100) {
  return useQuery({
    queryKey: ['activity'],
    queryFn: () => api.activity.list(limit),
    refetchInterval: 10000,
  })
}

export function useCreateAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.agents.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}

export function useUpdateAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Pick<Agent, 'name' | 'adapter' | 'workdir' | 'heartbeatSchedule'>> }) =>
      api.agents.update(id, data),
    onSuccess: (_result, { id }) => {
      qc.invalidateQueries({ queryKey: ['agents'] })
      qc.invalidateQueries({ queryKey: ['agent', id] })
    },
  })
}

export function useStartAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.agents.start(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}

export function useStopAgent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.agents.stop(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  })
}
