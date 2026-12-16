import { useQuery } from '@tanstack/react-query'

import { api } from '@/features/shared/data-access/api'

/**
 * Development builds only: show another wallet's public balances, to check the screens with real holdings
 * when the test wallet is empty. Quotes, simulations and signing always use the connected wallet.
 */
const PREVIEW_WALLET = __DEV__ ? process.env.EXPO_PUBLIC_PREVIEW_WALLET || undefined : undefined

export function useBriefing(wallet: string | undefined) {
  return useQuery({
    enabled: Boolean(wallet),
    queryFn: () => api.briefing(PREVIEW_WALLET ?? (wallet as string)),
    queryKey: ['briefing', wallet],
    staleTime: 30_000,
  })
}

export function useTargets() {
  return useQuery({ queryFn: api.targets, queryKey: ['targets'], staleTime: 60_000 })
}

/**
 * Seven daily values for the chart. Daily prices barely change, so a full answer is kept for a while.
 * An answer with no price history (market data was briefly unavailable) is asked for again soon.
 */
export function useHistory(wallet: string | undefined) {
  return useQuery({
    enabled: Boolean(wallet),
    queryFn: () => api.history(PREVIEW_WALLET ?? (wallet as string)),
    queryKey: ['history', wallet],
    refetchInterval: (query) => (query.state.data && query.state.data.tracked.length === 0 ? 30_000 : false),
    staleTime: (query) => (query.state.data?.tracked.length ? 5 * 60_000 : 0),
  })
}
