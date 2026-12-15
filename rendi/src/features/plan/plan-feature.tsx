import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Input } from 'heroui-native/input'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { registerBriefingTask } from '@/features/briefing/data-access/briefing-task'
import {
  cancelDailyBriefing,
  requestNotifications,
  scheduleDailyBriefing,
} from '@/features/briefing/data-access/notifications'
import { useBriefing, useTargets } from '@/features/briefing/data-access/use-briefing'
import { computeStreak, type Plan, summarizeFills } from '@/features/plan/data-access/plan-logic'
import { savePlan, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { flagTitle } from '@/features/review/data-access/verdict'
import { api, type Target, type TokenCheck } from '@/features/shared/data-access/api'
import { SOL_MINT, USDC_MINT } from '@/features/shared/data-access/config'
import { formatAmount, formatPrice, formatSignedPct, formatTime, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  BodyText,
  ChangeText,
  CheckRow,
  COLORS,
  Pill,
  SectionTitle,
  TokenAvatar,
} from '@/features/shared/ui/pocket-ui'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiStatusAlert } from '@/features/wallet/ui/wallet-ui-status-alert'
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
  const { tintColor } = useTheme()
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
    saved ? { mint: saved.buyMint, name: saved.buyName, symbol: saved.buySymbol } : null,
  )
  const [amountUsd, setAmountUsd] = useState(saved?.amountUsd ?? 5)
  const [hour, setHour] = useState(saved?.hour ?? 8)
  const [customMint, setCustomMint] = useState('')
  const [checked, setChecked] = useState<TokenCheck | null>(null)

  const check = useMutation({
    mutationFn: (mint: string) => api.tokenCheck(mint),
    onSuccess: (result) => setChecked(result),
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
    const allowed = await requestNotifications()
    if (allowed) {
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

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-black"
      contentContainerClassName="gap-6 px-4 py-2 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      {saved && (summary || streak > 0) ? (
        <Card className="gap-3 p-5">
          <View className="flex-row items-center justify-between">
            <SectionTitle>So far</SectionTitle>
            {streak > 0 ? (
              <Text className="text-sm font-semibold text-neutral-900 dark:text-white">{`${streak}-day streak`}</Text>
            ) : null}
          </View>
          {summary ? (
            <>
              <Text className="text-3xl font-bold text-neutral-900 dark:text-white">
                {`${formatAmount(summary.tokens)} ${saved.buySymbol}`}
              </Text>
              <BodyText>
                {`${summary.buys} buy${summary.buys === 1 ? '' : 's'}, ${formatUsd(summary.investedUsd)} in, average price ${formatPrice(summary.avgPriceUsd)}.`}
              </BodyText>
              {summary.valueUsd !== null && summary.pnlUsd !== null && summary.pnlPct !== null ? (
                <Text
                  className="text-base font-semibold"
                  style={{ color: summary.pnlUsd >= 0 ? COLORS.up : COLORS.down }}
                >
                  {`Worth ${formatUsd(summary.valueUsd)} now (${formatSignedPct(summary.pnlPct)})`}
                </Text>
              ) : null}
            </>
          ) : (
            <BodyText muted>Your first buy will show up here.</BodyText>
          )}
          {isSeeker ? <BodyText muted>Seeker perk: one missed day a week does not break your streak.</BodyText> : null}
        </Card>
      ) : null}

      <Card className="gap-4 p-5">
        <SectionTitle>Buy every day</SectionTitle>
        {targets.isPending ? <BodyText muted>Loading prices…</BodyText> : null}
        {targets.isError ? (
          <WalletUiStatusAlert description={formatError(targets.error)} status="danger" title="Could not load tokens" />
        ) : null}
        {(targets.data?.targets ?? []).map((target) => {
          const selected = buy?.mint === target.mint
          return (
            <Card
              className="flex-row items-center gap-3 p-3"
              key={target.mint}
              style={selected ? { borderColor: tintColor, borderWidth: 2 } : undefined}
            >
              <TokenAvatar symbol={target.symbol} />
              <View className="flex-1">
                <Text className="text-base font-semibold text-neutral-900 dark:text-white">{target.symbol}</Text>
                <Text className="text-sm text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                  {`${target.name} · ${KIND_LABEL[target.kind]}`}
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {target.priceUsd ? formatPrice(target.priceUsd) : 'No price'}
                </Text>
                <ChangeText pct={target.change24hPct} />
              </View>
              <Button
                size="sm"
                variant={selected ? 'primary' : 'outline'}
                onPress={() => setBuy({ mint: target.mint, name: target.name, symbol: target.symbol })}
              >
                {selected ? 'Chosen' : 'Choose'}
              </Button>
            </Card>
          )
        })}
        {targets.data ? <Attribution /> : null}
      </Card>

      <Card className="gap-3 p-5">
        <SectionTitle>Or any other token</SectionTitle>
        <BodyText muted>Paste a Solana token address. Rendi checks it with Coingecko before you can pick it.</BodyText>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(text) => {
            setCustomMint(text.trim())
            setChecked(null)
          }}
          placeholder="Token address"
          value={customMint}
        />
        <Button
          isDisabled={customMint.length < 32 || check.isPending}
          variant="outline"
          onPress={() => check.mutate(customMint)}
        >
          {check.isPending ? 'Checking…' : 'Check token'}
        </Button>
        {check.isError ? (
          <WalletUiStatusAlert description={formatError(check.error)} status="danger" title="Could not check it" />
        ) : null}
        {checked ? (
          <View className="gap-3">
            <Text className="text-lg font-bold text-neutral-900 dark:text-white">
              {`${checked.symbol ?? 'Unknown'}${checked.priceUsd ? ` · ${formatPrice(checked.priceUsd)}` : ''}`}
            </Text>
            {checked.flags.map((flag) => (
              <CheckRow detail={flag.text} key={flag.code} level={flag.level} title={flagTitle(flag)} />
            ))}
            {checked.verdict === 'block' ? (
              <BodyText muted>Rendi will not set up a daily buy for this token.</BodyText>
            ) : (
              <Button
                variant="outline"
                onPress={() =>
                  setBuy({ mint: checked.mint, name: checked.name ?? 'Token', symbol: checked.symbol ?? 'TOKEN' })
                }
              >
                {buy?.mint === checked.mint ? 'Chosen' : `Choose ${checked.symbol ?? 'this token'}`}
              </Button>
            )}
            <Attribution />
          </View>
        ) : null}
      </Card>

      <Card className="gap-4 p-5">
        <SectionTitle>How much</SectionTitle>
        <View className="flex-row flex-wrap gap-2">
          {AMOUNTS.map((amount) => (
            <Pill
              key={amount}
              label={`$${amount}`}
              onPress={() => setAmountUsd(amount)}
              selected={amountUsd === amount}
              tintColor={tintColor}
            />
          ))}
        </View>
        <SectionTitle>Paid with</SectionTitle>
        <View className="flex-row flex-wrap gap-2">
          {payOptions.map((option) => (
            <Pill
              key={option.mint}
              label={option.symbol}
              onPress={() => setPayMint(option.mint)}
              selected={payMint === option.mint}
              tintColor={tintColor}
            />
          ))}
        </View>
        <SectionTitle>Briefing time</SectionTitle>
        <View className="flex-row flex-wrap gap-2">
          {HOURS.map((option) => (
            <Pill
              key={option}
              label={formatTime(option, 0)}
              onPress={() => setHour(option)}
              selected={hour === option}
              tintColor={tintColor}
            />
          ))}
        </View>
      </Card>

      <View className="gap-3">
        {buy ? (
          <BodyText>
            {buy.mint === payMint
              ? 'Pick a token different from the one you pay with.'
              : `${formatUsd(amountUsd)} of ${buy.symbol} a day, paid with ${paySymbol}. You approve each buy yourself: Rendi never holds your keys or your funds.`}
          </BodyText>
        ) : (
          <BodyText muted>Choose a token above.</BodyText>
        )}
        <Button isDisabled={!canSave} size="lg" onPress={() => void save(true)}>
          {saved?.enabled ? 'Update daily buy' : 'Start daily buy'}
        </Button>
        {saved?.enabled ? (
          <Button variant="outline" onPress={() => void save(false)}>
            Pause
          </Button>
        ) : null}
      </View>
    </ScrollView>
  )
}
