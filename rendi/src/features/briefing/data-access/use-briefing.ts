import { useQuery } from '@tanstack/react-query'

import { api } from '@/features/shared/data-access/api'

export function useBriefing(wallet: string | undefined) {
  return useQuery({
    enabled: Boolean(wallet),
    queryFn: () => api.briefing(wallet as string),
    queryKey: ['briefing', wallet],
    staleTime: 30_000,
  })
}

export function useTargets() {
  return useQuery({ queryFn: api.targets, queryKey: ['targets'], staleTime: 60_000 })
}
