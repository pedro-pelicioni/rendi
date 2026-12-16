import { useQuery } from '@tanstack/react-query'

import type { ProfileId } from '@/features/investor/data-access/investor-profile'
import { api } from '@/features/shared/data-access/api'

/** Yields change slowly and the server keeps them for 30 minutes, so the app does not ask again for a while. */
export function useYields(profile: ProfileId | null) {
  return useQuery({
    enabled: Boolean(profile),
    queryFn: () => api.yields(profile as ProfileId),
    queryKey: ['yields', profile],
    retry: 1,
    staleTime: 10 * 60_000,
  })
}
