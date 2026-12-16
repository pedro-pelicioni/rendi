import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { registerBriefingTask } from '@/features/briefing/data-access/briefing-task'
import {
  cancelDailyBriefing,
  requestNotifications,
  scheduleDailyBriefing,
} from '@/features/briefing/data-access/notifications'
import { useBriefing, useTargets } from '@/features/briefing/data-access/use-briefing'
import { XP } from '@/features/game/data-access/game-logic'
import { logEvent } from '@/features/game/data-access/game-store'
import { computeStreak, type Plan, summarizeFills } from '@/features/plan/data-access/plan-logic'
import { savePlan, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import type { Target } from '@/features/shared/data-access/api'
import { SOL_MINT, USDC_MINT } from '@/features/shared/data-access/config'
import { formatAmount, formatPrice, formatSignedPct, formatTime, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  ChangeText,
  Divider,
  Figure,
  GhostButton,
  Notice,
  Panel,
  Pill,
  PrimaryButton,
  Screen,
  SectionTitle,
  Tag,
  TokenAvatar,
  Txt,
} from '@/features/shared/ui/kit'
import { PixelButton } from '@/features/shared/ui/pixel'
import { color, EDGE } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { formatError } from '@/features/wallet/util/format-error'

const AMOUNTS = [1, 5, 10, 25]
const HOURS = [7, 8, 9, 12, 18, 21]
const KIND_LABEL: Record<Target['kind'], string> = { crypto: 'Crypto', seeker: 'Seeker', stock: 'Tokenized stock' }

interface Choice {
  mint: string
  name: string
  symbol: string
}

/** Forge Hills: the daily buy. One token, one small amount, once a day, signed by you. */
export function PlanFeature() {
  const router = useRouter()
  // The Radar can hand over a token it just checked.
  const picked = useLocalSearchParams<{ mint?: string; name?: string; symbol?: string }>()
  const { toast } = useToast()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const saved = usePlan()
  const fills = useFills()
  const targets = useTargets()
  const briefing = useBriefing(address)
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const isSeeker = Boolean(address && seeker.data)

  const [payMint, setPayMint] = useState(saved?.payMint ?? USDC_MINT)
  const [buy, setBuy] = useState<Choice | null>(
    picked.mint
      ? { mint: picked.mint, name: picked.name ?? 'Token', symbol: picked.symbol ?? 'TOKEN' }
      : saved
        ? { mint: saved.buyMint, name: saved.buyName, symbol: saved.buySymbol }
        : null,
  )
  const [amountUsd, setAmountUsd] = useState(saved?.amountUsd ?? 5)
  const [hour, setHour] = useState(saved?.hour ?? 8)

  const payOptions = targets.data?.payWith ?? [
    { decimals: 6, mint: USDC_MINT, name: 'USD Coin', symbol: 'USDC' },
    { decimals: 9, mint: SOL_MINT, name: 'Solana', symbol: 'SOL' },
  ]
  const paySymbol = payOptions.find((option) => option.mint === payMint)?.symbol ?? 'USDC'
  const canSave = Boolean(buy) && buy?.mint !== payMint

  async function save(enabled: boolean) {
    if (!buy) return
    const plan: Plan = {
      amountUsd,
      buyMint: buy.mint,
      buyName: buy.name,
      buySymbol: buy.symbol,
      enabled,
      hour,
      minute: 0,
      payMint,
      paySymbol,
    }
    savePlan(plan)
    if (!enabled) {
      await cancelDailyBriefing()
      toast.show({ label: 'Daily buy paused', placement: 'bottom', variant: 'default' })
      return
    }
    logEvent('plan-set')
    const allowed = await requestNotifications()
    if (allowed) {
      logEvent('notifications-on')
      const content = buildNotificationContent(
        briefing.data?.notification ?? { body: 'Your morning briefing is ready.', title: 'Good morning' },
        plan,
        fills,
        new Date(),
      )
      await scheduleDailyBriefing(plan, content)
      await registerBriefingTask()
    }
    toast.show({
      description: allowed
        ? `You will get your briefing at ${formatTime(hour, 0)} every day.`
        : 'Notifications are off, so open Rendi each morning to review the buy.',
      label: 'Daily buy saved',
      placement: 'bottom',
      variant: allowed ? 'success' : 'warning',
    })
  }

  const currentPrice =
    saved && targets.data
      ? (targets.data.targets.find((target) => target.mint === saved.buyMint)?.priceUsd ?? null)
      : null
  const summary = saved ? summarizeFills(fills, saved.buyMint, currentPrice) : null
  const streak = computeStreak(fills, new Date(), { graceDay: isSeeker })
  const fromRadar = buy && !(targets.data?.targets ?? []).some((target) => target.mint === buy.mint)

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Txt style={{ flex: 1 }} tone="soft">
          {saved?.enabled
            ? 'The forge is lit. Change the token, the amount or the time whenever you like.'
            : 'Pick a token and a small amount. Each morning the buy is ready, and you sign it yourself.'}
        </Txt>
        {streak > 0 ? <Tag label={`${streak} ${streak === 1 ? 'day' : 'days'} in a row`} tone="accent" /> : null}
      </View>
      {isSeeker ? (
        <Txt tone="dim" variant="small">
          Seeker perk: one missed day a week does not break your streak.
        </Txt>
      ) : null}

      {saved && summary ? (
        <Panel>
          <SectionTitle>Bought so far</SectionTitle>
          <View style={{ gap: 2 }}>
            <Figure size="lg">{`${formatAmount(summary.tokens)} ${saved.buySymbol}`}</Figure>
            <Txt tone="muted" variant="small">
              {`${summary.buys} buy${summary.buys === 1 ? '' : 's'}, ${formatUsd(summary.investedUsd)} in, average price ${formatPrice(summary.avgPriceUsd)}.`}
            </Txt>
          </View>
          {summary.valueUsd !== null && summary.pnlUsd !== null && summary.pnlPct !== null ? (
            <Figure tone={summary.pnlUsd >= 0 ? 'up' : 'down'}>
              {`Worth ${formatUsd(summary.valueUsd)} now (${formatSignedPct(summary.pnlPct)})`}
            </Figure>
          ) : null}
        </Panel>
      ) : null}

      <SectionTitle>Token</SectionTitle>
      {fromRadar && buy ? (
        <Panel tone="accent">
          <Txt variant="heading">{`${buy.symbol}, from the Radar`}</Txt>
          <Txt tone="muted" variant="small">
            {buy.name}
          </Txt>
        </Panel>
      ) : null}

      <Panel style={{ gap: 0, paddingVertical: 6 }}>
        {targets.isPending ? (
          <Txt style={{ paddingVertical: 12 }} tone="muted" variant="small">
            Loading prices…
          </Txt>
        ) : null}
        {targets.isError ? (
          <View style={{ paddingVertical: 12 }}>
            <Notice text={formatError(targets.error)} title="Could not load tokens" />
          </View>
        ) : null}
        {(targets.data?.targets ?? []).map((target, index) => {
          const selected = buy?.mint === target.mint
          return (
            <View key={target.mint}>
              {index > 0 ? <Divider /> : null}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setBuy({ mint: target.mint, name: target.name, symbol: target.symbol })}
                style={({ pressed }) => [styles.tokenRow, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.radio, selected && styles.radioOn]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
                <TokenAvatar imageUrl={target.imageUrl} size={32} symbol={target.symbol} />
                <View style={{ flex: 1 }}>
                  <Txt variant="heading">{target.symbol}</Txt>
                  <Txt numberOfLines={1} tone="muted" variant="small">
                    {`${target.name}, ${KIND_LABEL[target.kind].toLowerCase()}`}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Figure>{target.priceUsd ? formatPrice(target.priceUsd) : 'No price'}</Figure>
                  <ChangeText pct={target.change24hPct} />
                </View>
              </Pressable>
            </View>
          )
        })}
      </Panel>
      {targets.data ? <Attribution /> : null}

      <PixelButton
        label="Check another token at the Radar"
        onPress={() => router.navigate('/radar')}
        size="sm"
        tone="plain"
      />

      <Panel>
        <SectionTitle>Amount a day</SectionTitle>
        <View style={styles.pills}>
          {AMOUNTS.map((amount) => (
            <Pill
              key={amount}
              label={`$${amount}`}
              onPress={() => setAmountUsd(amount)}
              selected={amountUsd === amount}
            />
          ))}
        </View>
        <SectionTitle>Paid with</SectionTitle>
        <View style={styles.pills}>
          {payOptions.map((option) => (
            <Pill
              key={option.mint}
              label={option.symbol}
              onPress={() => setPayMint(option.mint)}
              selected={payMint === option.mint}
            />
          ))}
        </View>
        <SectionTitle>Briefing time</SectionTitle>
        <View style={styles.pills}>
          {HOURS.map((option) => (
            <Pill
              key={option}
              label={formatTime(option, 0)}
              onPress={() => setHour(option)}
              selected={hour === option}
            />
          ))}
        </View>
      </Panel>

      <View style={{ gap: 12 }}>
        <Txt tone={buy ? 'soft' : 'muted'} variant="small">
          {!buy
            ? 'Choose a token above, or check another one at the Radar.'
            : buy.mint === payMint
              ? 'Pick a token different from the one you pay with.'
              : `${formatUsd(amountUsd)} of ${buy.symbol} a day, paid with ${paySymbol}. Rendi never holds your keys or your funds.`}
        </Txt>
        <PrimaryButton
          disabled={!canSave}
          hint={saved ? undefined : `+${XP.planSet} XP`}
          label={saved?.enabled ? 'Update daily buy' : 'Start daily buy'}
          onPress={() => void save(true)}
        />
        {saved?.enabled ? <GhostButton label="Pause" onPress={() => void save(false)} /> : null}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  radio: {
    alignItems: 'center',
    borderColor: color.dim,
    borderWidth: EDGE,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  radioDot: { backgroundColor: color.accent, height: 10, width: 10 },
  radioOn: { borderColor: color.accent },
  tokenRow: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 64, paddingVertical: 10 },
})
