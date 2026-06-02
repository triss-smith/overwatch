import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.js'

export function useLinearConfig() {
  return useQuery({
    queryKey: ['linear-config'],
    queryFn: api.linear.getConfig,
  })
}

export function useSaveLinearConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.linear.saveConfig,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['linear-config'] }),
  })
}

export function useTestLinear() {
  return useMutation({
    mutationFn: api.linear.testIssues,
  })
}

export function useRunHeartbeat() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (agentId: string) => api.heartbeat.runNow(agentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agents'] })
      qc.invalidateQueries({ queryKey: ['sessions'] })
    },
  })
}
