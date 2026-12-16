import { getPrimarySkrDomain, getSkrDomains } from '@solana-mobile/skr-domain'
import type { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'

/**
 * The wallet's .skr name. The primary name when the owner set one; otherwise the first name the wallet
 * owns, because many Seeker owners hold a name without ever marking it primary.
 */
export async function findSkrName(address: Address) {
  const primary = await getPrimarySkrDomain(mainnetRpc, address)
  if (primary) return primary
  const owned = await getSkrDomains(mainnetRpc, address)
  return [...owned].sort()[0] ?? null
}

export function useSkrName(address: Address | null) {
  return useQuery({
    enabled: Boolean(address),
    queryFn: () => findSkrName(address as Address),
    queryKey: ['skr-name', address],
    // Names rarely change; don't hit mainnet on every mount.
    staleTime: 60 * 60 * 1000,
  })
}
