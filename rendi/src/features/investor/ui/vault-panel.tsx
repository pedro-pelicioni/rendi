import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { Linking, View } from 'react-native'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { XP } from '@/features/game/data-access/game-logic'
import { logEvent } from '@/features/game/data-access/game-store'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import {
  amountForPayback,
  KEY_SOL_ESTIMATE,
  monthsText,
  monthsToKey,
  PAYBACK_GOAL_MONTHS,
  paybackMonths,
  type VaultState,
} from '@/features/investor/data-access/vault'
import { formatApy } from '@/features/investor/ui/risk-tag'
import { KeyArt } from '@/features/investor/ui/vault-key'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { formatUsd } from '@/features/shared/data-access/format'
import {
  Figure,
  GhostButton,
  Panel,
  PixelMeter,
  PixelText,
  PrimaryButton,
  SectionTitle,
  Tag,
  Txt,
} from '@/features/shared/ui/kit'

const LADDER = [10, 25, 50, 100]

/** The Vault in the Base: locked with its quest, or open with its key being earned back. */
export function VaultPanel({ address, vault }: { address?: string; vault: VaultState }) {
  const router = useRouter()
  const investor = useInvestor()
  const yields = useYields(investor?.id ?? null)
  const briefing = useBriefing(address)
  const pools = yields.data?.pools ?? []
  const pool = pools.find((item) => item.deposit && item.risk === 'low') ?? pools.find((item) => item.deposit)
  const solPrice = briefing.data?.holdings.find((holding) => holding.mint === SOL_MINT)?.priceUsd ?? null
  const keyUsd = solPrice ? KEY_SOL_ESTIMATE * solPrice : null
  const keyPaid = Boolean(vault.open && vault.keyUsd && vault.paidBack >= 1)

  useEffect(() => {
    if (keyPaid) logEvent('vault-key')
  }, [keyPaid])

  const openVault = pool
    ? () => router.navigate({ params: { pool: pool.id }, pathname: '/deposit' })
    : investor
      ? undefined
      : retakeProfile

  if (vault.open) {
    const left = monthsToKey(vault)
    return (
      <Panel tone="accent">
        <SectionTitle right={<Tag label={`Level ${vault.level}`} tone="accent" />}>Vault</SectionTitle>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <KeyArt size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="title">{`${formatUsd(vault.principalUsd)} working`}</Txt>
            <Txt tone="soft" variant="small">
              {`Kept ${vault.daysKept} ${vault.daysKept === 1 ? 'day' : 'days'}. About ${formatUsd(vault.earnedUsd)} earned so far, at the rate of the day you deposited.`}
            </Txt>
          </View>
        </View>
        {vault.keyUsd ? (
          <View style={{ gap: 8 }}>
            <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt tone="soft" variant="label">
                Key paid back
              </Txt>
              <Figure size="sm" tone={keyPaid ? 'up' : 'accent'}>{`${Math.floor(vault.paidBack * 100)}%`}</Figure>
            </View>
            <PixelMeter tone={keyPaid ? 'up' : 'accent'} value={vault.paidBack} />
            <Txt tone="muted" variant="small">
              {keyPaid
                ? 'The vault has earned back its key. Everything from here is yours.'
                : `About ${monthsText(left)} to go. The key cost ${formatUsd(vault.keyUsd)}.`}
            </Txt>
          </View>
        ) : (
          <Txt tone="muted" variant="small">
            No key to earn back: your account was already open.
          </Txt>
        )}
        {vault.next !== null ? (
          <Txt
            tone="dim"
            variant="small"
          >{`Level ${vault.level + 1} at ${vault.next} days kept. The vault grows with time, not with size.`}</Txt>
        ) : null}
        {pool ? <GhostButton label="Deposit more" onPress={() => openVault?.()} /> : null}
        <GhostButton
          label="See or withdraw on Kamino"
          onPress={() => void Linking.openURL('https://app.kamino.finance/lending')}
        />
      </Panel>
    )
  }

  const need = pool && keyUsd ? amountForPayback(keyUsd, pool.apy) : null
  return (
    <Panel>
      <SectionTitle right={<Tag label="Locked" />}>Vault</SectionTitle>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <KeyArt size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="title">Your idle dollars could work here</Txt>
          <Txt tone="soft" variant="small">
            {`The first deposit buys the key: about ${KEY_SOL_ESTIMATE} SOL${keyUsd ? ` ($${keyUsd.toFixed(2)})` : ''}, once. Then the vault earns it back.`}
          </Txt>
        </View>
      </View>

      {pool?.deposit && keyUsd && need !== null ? (
        <View style={{ gap: 10 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
            <PixelText size={15} tone="accent">
              Quest
            </PixelText>
            <Txt variant="heading">Earn the key back within a year</Txt>
          </View>
          {LADDER.filter((amount) => amount <= (pool.deposit?.maxUsd ?? 0)).map((amount) => {
            const months = paybackMonths(keyUsd, amount, pool.apy)
            const done = months <= PAYBACK_GOAL_MONTHS
            return (
              <View key={amount} style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
                <Figure size="sm" style={{ width: 44 }} tone={done ? 'text' : 'muted'}>{`$${amount}`}</Figure>
                <View style={{ flex: 1 }}>
                  <PixelMeter
                    segments={12}
                    tone={done ? 'up' : 'dim'}
                    value={Math.min(1, PAYBACK_GOAL_MONTHS / months)}
                  />
                </View>
                <Figure size="sm" style={{ textAlign: 'right', width: 64 }} tone={done ? 'up' : 'dim'}>
                  {months < 1 ? '<1 mo' : `${Math.ceil(months)} mo`}
                </Figure>
              </View>
            )
          })}
          <Txt tone="muted" variant="small">
            {`Months each deposit needs to earn back the key, at ${formatApy(pool.apy)} on ${pool.project}. From $${need} it takes a year or less.`}
          </Txt>
        </View>
      ) : null}

      {!address ? (
        <Txt tone="muted" variant="small">
          Connect your wallet to open it.
        </Txt>
      ) : openVault ? (
        <PrimaryButton
          hint={`+${XP.deposit} XP`}
          label={pool ? 'Open the vault' : 'Find my profile'}
          onPress={openVault}
        />
      ) : null}
    </Panel>
  )
}
