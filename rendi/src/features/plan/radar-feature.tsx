import { useMutation } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { DAILY_CAP, XP } from '@/features/game/data-access/game-logic'
import { logEvent, useGame, useGameEvents } from '@/features/game/data-access/game-store'
import { dateKey } from '@/features/plan/data-access/plan-logic'
import { TokenVerdict } from '@/features/plan/ui/token-verdict'
import { flagTitle } from '@/features/review/data-access/verdict'
import { api, type TokenCheck } from '@/features/shared/data-access/api'
import { formatPrice } from '@/features/shared/data-access/format'
import { Attribution, CheckRow, Field, Figure, Notice, Panel, PixelText, Screen, Txt } from '@/features/shared/ui/kit'
import { PixelButton } from '@/features/shared/ui/pixel'
import { color, EDGE } from '@/features/shared/ui/theme'
import { formatError } from '@/features/wallet/util/format-error'

/** Well-known tokens to try the Radar on, for anyone without an address at hand. */
const EXAMPLES = [
  { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', symbol: 'BONK' },
  { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', symbol: 'WIF' },
  { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP' },
]

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

/** The Radar Tower: any Solana token, checked with CoinGecko data before it gets near the hoard. */
export function RadarFeature() {
  const router = useRouter()
  const game = useGame()
  const events = useGameEvents()
  const [mint, setMint] = useState('')
  const [checked, setChecked] = useState<TokenCheck | null>(null)
  const today = dateKey(new Date(currentTime()))
  const checksToday = events.filter((event) => event.kind === 'token-check' && event.day === today).length
  const earns = checksToday < (DAILY_CAP['token-check'] ?? 0)

  const check = useMutation({
    mutationFn: (address: string) => api.tokenCheck(address),
    onSuccess: (result) => {
      setChecked(result)
      logEvent('token-check')
    },
  })

  function scan(address: string) {
    setMint(address)
    setChecked(null)
    check.mutate(address)
  }

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <Txt tone="soft">
        Paste any Solana token address. The Radar reads its buyers, holders, age and price from CoinGecko and tells you
        what it finds, before the token gets near your hoard.
      </Txt>

      <Panel>
        <Field
          onChangeText={(text) => {
            setMint(text.trim())
            setChecked(null)
          }}
          placeholder="Token address"
          value={mint}
        />
        <PixelButton
          disabled={mint.length < 32 || check.isPending}
          hint={earns && !check.isPending ? `+${XP.tokenCheck} XP` : undefined}
          label={check.isPending ? 'Scanning…' : 'Scan token'}
          onPress={() => scan(mint)}
        />
        <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Txt tone="muted" variant="small">
            Try one:
          </Txt>
          {EXAMPLES.map((example) => (
            <Pressable
              accessibilityLabel={`Scan ${example.symbol}`}
              accessibilityRole="button"
              disabled={check.isPending}
              key={example.mint}
              onPress={() => scan(example.mint)}
              style={({ pressed }) => ({
                borderColor: color.line,
                borderWidth: EDGE,
                opacity: pressed ? 0.7 : 1,
                paddingHorizontal: 10,
                paddingVertical: 4,
              })}
            >
              <PixelText size={14}>{example.symbol}</PixelText>
            </Pressable>
          ))}
        </View>
        {check.isError ? <Notice text={formatError(check.error)} title="Could not scan it" /> : null}
      </Panel>

      {checked ? (
        <Panel>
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
            <PixelButton
              label="Use it for my daily buy"
              onPress={() =>
                router.navigate({
                  params: { mint: checked.mint, name: checked.name ?? 'Token', symbol: checked.symbol ?? 'TOKEN' },
                  pathname: '/forge',
                })
              }
              size="sm"
              tone="plain"
            />
          )}
        </Panel>
      ) : null}

      <Txt tone="dim" variant="small">
        {`${game.checks} ${game.checks === 1 ? 'token' : 'tokens'} checked so far. XP for up to three a day.`}
      </Txt>
      <Attribution />
    </Screen>
  )
}
