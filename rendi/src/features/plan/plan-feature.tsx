import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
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
import { weeklyMissions, XP } from '@/features/game/data-access/game-logic'
import { logEvent, useGameEvents } from '@/features/game/data-access/game-store'
import { computeStreak, type Plan, summarizeFills } from '@/features/plan/data-access/plan-logic'
import { savePlan, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { TokenVerdict } from '@/features/plan/ui/token-verdict'
import { flagTitle } from '@/features/review/data-access/verdict'
import { api, type Target, type TokenCheck } from '@/features/shared/data-access/api'
import { SOL_MINT, USDC_MINT } from '@/features/shared/data-access/config'
import { formatAmount, formatPrice, formatSignedPct, formatTime, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  ChangeText,
  CheckRow,
  Divider,
  Field,
  Figure,
  GhostButton,
  Meter,
  Notice,
  Panel,
  Pill,
  PrimaryButton,
  Screen,
  ScreenTitle,
  SectionTitle,
  Tag,
  TokenAvatar,
  Txt,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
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

export function PlanFeature() {
  const { toast } = useToast()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const saved = usePlan()
  const fills = useFills()
  const events = useGameEvents()
  const targets = useTargets()
  const briefing = useBriefing(address)
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const isSeeker = Boolean(address && seeker.data)

  const [payMint, setPayMint] = useState(saved?.payMint ?? USDC_MINT)
  const [buy, setBuy] = useState<Choice | null>(
    saved ? { mint: saved.buyMint, name: saved.buyName, symbol: saved.buySymbol } : null,
  )
  const [amountUsd, setAmountUsd] = useState(saved?.amountUsd ?? 5)
  const [hour, setHour] = useState(saved?.hour ?? 8)
  const [customMint, setCustomMint] = useState('')
  const [checked, setChecked] = useState<TokenCheck | null>(null)

  const check = useMutation({
    mutationFn: (mint: string) => api.tokenCheck(mint),
    onSuccess: (result) => {
      setChecked(result)
      logEvent('token-check')
    },
  })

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
  const missions = weeklyMissions(fills, events, new Date())

  return (
    <Screen inset keyboardShouldPersistTaps="handled">
      <ScreenTitle
        right={streak > 0 ? <Tag label={`${streak}-day streak`} tone="accent" /> : undefined}
        title="Missions"
      />

      <Panel>
        <SectionTitle>This week</SectionTitle>
        {missions.map((mission, index) => (
          <View key={mission.id} style={{ gap: 14 }}>
            {index > 0 ? <Divider /> : null}
            <View style={{ gap: 8 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                {mission.done ? <Ionicons color={color.up} name="checkmark-circle" size={18} /> : null}
                <Txt style={{ flex: 1 }} variant="heading">
                  {mission.title}
                </Txt>
                <Figure size="sm" tone={mission.done ? 'muted' : 'accent'}>
                  {mission.reward}
                </Figure>
              </View>
              <Txt tone="muted" variant="small">
                {mission.text}
              </Txt>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Meter height={4} tone={mission.done ? 'up' : 'accent'} value={mission.progress / mission.goal} />
                </View>
                <Figure size="sm" tone="muted">{`${mission.progress} / ${mission.goal}`}</Figure>
              </View>
            </View>
          </View>
        ))}
        {isSeeker ? (
          <Txt tone="dim" variant="small">
            Seeker perk: one missed day a week does not break your streak.
          </Txt>
        ) : null}
      </Panel>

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

      <View style={{ gap: 4, paddingTop: 8 }}>
        <Txt variant="title">Your daily buy</Txt>
        <Txt tone="muted" variant="small">
          One token, one small amount, once a day. You approve each buy in your own wallet.
        </Txt>
      </View>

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

      <Panel>
        <View style={{ gap: 4 }}>
          <Txt variant="heading">Or any other token</Txt>
          <Txt tone="muted" variant="small">
            Paste a Solana token address. Rendi checks its liquidity, holders and price with CoinGecko before you can
            pick it.
          </Txt>
        </View>
        <Field
          onChangeText={(text) => {
            setCustomMint(text.trim())
            setChecked(null)
          }}
          placeholder="Token address"
          value={customMint}
        />
        <GhostButton
          disabled={customMint.length < 32 || check.isPending}
          label={check.isPending ? 'Checking…' : 'Check token'}
          onPress={() => check.mutate(customMint)}
        />
        {check.isError ? <Notice text={formatError(check.error)} title="Could not check it" /> : null}
        {checked ? (
          <View style={{ gap: 14 }}>
            <Divider />
            <TokenVerdict check={checked} />
            <View style={{ gap: 2 }}>
              <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt variant="title">{checked.symbol ?? 'Unknown token'}</Txt>
                {checked.priceUsd ? <Figure>{formatPrice(checked.priceUsd)}</Figure> : null}
              </View>
              <Txt numberOfLines={1} tone="muted" variant="small">
                {`${checked.name ?? 'No name'} · ${checked.mint.slice(0, 4)}…${checked.mint.slice(-4)}`}
              </Txt>
            </View>
            {checked.flags.map((flag) => (
              <CheckRow detail={flag.text} key={flag.code} level={flag.level} title={flagTitle(flag)} />
            ))}
            {checked.verdict === 'block' ? (
              <Notice text="Rendi will not set up a daily buy for this token." title="Refused" />
            ) : (
              <GhostButton
                label={buy?.mint === checked.mint ? 'Chosen' : `Choose ${checked.symbol ?? 'this token'}`}
                onPress={() =>
                  setBuy({ mint: checked.mint, name: checked.name ?? 'Token', symbol: checked.symbol ?? 'TOKEN' })
                }
              />
            )}
            <Attribution />
          </View>
        ) : null}
      </Panel>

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
            ? 'Choose a token above.'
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
    borderRadius: 10,
    borderWidth: 1.5,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  radioDot: { backgroundColor: color.accent, borderRadius: 5, height: 10, width: 10 },
  radioOn: { borderColor: color.accent },
  tokenRow: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 64, paddingVertical: 10 },
})
