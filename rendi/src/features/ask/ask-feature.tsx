import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { type ComponentRef, useRef, useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { type ChatTurn, MAX_QUESTION, requestTurns, suggestionsFor } from '@/features/ask/data-access/ask-logic'
import { addTurn, chatFor, clearChat, useChat } from '@/features/ask/data-access/ask-store'
import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { achievements, XP } from '@/features/game/data-access/game-logic'
import { logEvent, useGame } from '@/features/game/data-access/game-store'
import { renRank } from '@/features/game/data-access/ren'
import { RenSprite } from '@/features/game/ui/ren'
import { PROFILES } from '@/features/investor/data-access/investor-profile'
import { useInvestor } from '@/features/investor/data-access/investor-store'
import { useDeposits } from '@/features/investor/data-access/deposit-store'
import { vaultState } from '@/features/investor/data-access/vault'
import { computeStreak } from '@/features/plan/data-access/plan-logic'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { type AskGame, api } from '@/features/shared/data-access/api'
import { PixelText, Tag, Txt } from '@/features/shared/ui/kit'
import { NamePlate, PixelBox, PixelButton, Typewriter } from '@/features/shared/ui/pixel'
import { color, font } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { useSkrName } from '@/features/wallet/data-access/use-skr-name'
import { formatError } from '@/features/wallet/util/format-error'

/** Stands in for a wallet before one is connected; the lookups that take it find nothing. */
const NO_WALLET = '11111111111111111111111111111111' as Account['address']

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

export function AskFeature() {
  const wallet = useMobileWallet()
  return <AskRen address={wallet.account?.address ?? null} />
}

function AskRen({ address }: { address: Account['address'] | null }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const [text, setText] = useState('')
  const [freshAt, setFreshAt] = useState<string | null>(null)
  const turns = useChat(address ?? 'none')
  const game = useGame()
  const fills = useFills()
  const plan = usePlan()
  const investor = useInvestor()
  const deposits = useDeposits()
  const briefing = useBriefing(address ?? undefined)
  const seeker = useHasSeekerGenesisToken(address ?? NO_WALLET)
  const skr = useSkrName(address)

  const now = currentTime()
  const vault = vaultState(deposits, now)
  const sheet: AskGame = {
    achievements: achievements(game, { hasSkrName: Boolean(skr.data), isSeeker: Boolean(seeker.data) })
      .filter((item) => item.earned)
      .map((item) => item.title),
    buys: game.buys,
    level: game.level,
    planToken: plan?.enabled ? plan.buySymbol : null,
    profileName: investor ? PROFILES[investor.id].name : null,
    refused: game.shields,
    streakDays: computeStreak(fills, new Date(now), { graceDay: Boolean(seeker.data) }),
    title: renRank(game.level).name,
    vault: {
      daysKept: vault.daysKept,
      keyPaidBackPct: Math.floor(vault.paidBack * 100),
      open: vault.open,
      principalUsd: vault.principalUsd,
    },
    xp: game.xp,
  }

  const ask = useMutation({
    mutationFn: (question: string) =>
      api.ask({
        game: sheet,
        // The question itself was already saved, so the turns before it come from the store.
        messages: requestTurns(chatFor(address!).slice(0, -1), question),
        profile: investor?.id ?? 'steady',
        wallet: address!,
      }),
    onSuccess: (reply) => {
      const at = new Date().toISOString()
      addTurn(address!, { at, content: reply.answer, role: 'assistant' })
      setFreshAt(at)
      logEvent('ask')
    },
  })

  function send(question: string) {
    const clean = question.trim().slice(0, MAX_QUESTION)
    if (!clean || !address || ask.isPending) return
    addTurn(address, { at: new Date().toISOString(), content: clean, role: 'user' })
    setText('')
    ask.mutate(clean)
  }

  const lastQuestion = [...turns].reverse().find((turn) => turn.role === 'user')?.content ?? null
  const suggestions = suggestionsFor({
    hasHoldings: (briefing.data?.holdings.length ?? 0) > 0,
    idleUsd: briefing.data?.idleStableUsd ?? 0,
    level: game.level,
    vaultOpen: vault.open,
  })

  return (
    <KeyboardAvoidingView behavior="padding" style={{ backgroundColor: color.bg, flex: 1 }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: 10,
          paddingHorizontal: 16,
          paddingTop: insets.top + 8,
        }}
      >
        <Pressable accessibilityLabel="Back" accessibilityRole="button" hitSlop={10} onPress={() => router.back()}>
          <Ionicons color={color.text} name="chevron-back" size={26} />
        </Pressable>
        <PixelText size={22} style={{ flex: 1 }}>
          Ask Ren
        </PixelText>
        {turns.length > 0 && address ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => clearChat(address)}>
            <Txt tone="muted" variant="label">
              New chat
            </Txt>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        ref={scroll}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
          <PixelBox edge={color.accent} fill={color.accentWash} padding={6} shadow={false}>
            <RenSprite mood={ask.isPending ? 'wait' : 'happy'} size={72} />
          </PixelBox>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
              <PixelText size={18} tone="accent">
                Ren
              </PixelText>
              <Tag label={`+${XP.ask} XP a day`} tone="accent" />
            </View>
            <Txt tone="soft" variant="small">
              Guards your hoard. Reads your wallet, today’s prices and your quests before every answer.
            </Txt>
          </View>
        </View>

        {!address ? (
          <RenSays text="Connect your wallet on Home first. I can only read a hoard I can see." />
        ) : turns.length === 0 ? (
          <RenSays
            animate
            text={`Hi${skr.data ? `, ${skr.data}` : ''}. I watch every coin in your wallet. Ask me why it moved, what is risky or how to finish a quest.`}
          />
        ) : (
          turns.map((turn) => <Bubble fresh={turn.at === freshAt} key={`${turn.at}-${turn.role}`} turn={turn} />)
        )}

        {ask.isPending ? <RenSays text="Reading your hoard…" thinking /> : null}
        {ask.isError ? (
          <PixelBox edge={color.down}>
            <Txt tone="down" variant="label">
              {formatError(ask.error)}
            </Txt>
            {lastQuestion ? (
              <View style={{ flexDirection: 'row' }}>
                <PixelButton label="Ask again" onPress={() => ask.mutate(lastQuestion)} size="sm" tone="plain" />
              </View>
            ) : null}
          </PixelBox>
        ) : null}

        {address && !ask.isPending ? (
          <View style={{ gap: 8 }}>
            {suggestions.map((question) => (
              <Pressable
                accessibilityRole="button"
                key={question}
                onPress={() => send(question)}
                style={({ pressed }) => ({
                  alignItems: 'center',
                  borderColor: pressed ? color.accent : color.line,
                  borderWidth: 2,
                  flexDirection: 'row',
                  gap: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                })}
              >
                <PixelText size={15} tone="accent">
                  ▶
                </PixelText>
                <Txt style={{ flex: 1 }} variant="body">
                  {question}
                </Txt>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Txt tone="dim" variant="small">
          Answers by Claude, from your wallet and CoinGecko prices. Not financial advice: you sign every move yourself.
        </Txt>
      </ScrollView>

      {address ? (
        <View
          style={{
            alignItems: 'flex-end',
            backgroundColor: color.bg,
            borderColor: color.line,
            borderTopWidth: 2,
            flexDirection: 'row',
            gap: 10,
            paddingBottom: insets.bottom + 10,
            paddingHorizontal: 16,
            paddingTop: 10,
          }}
        >
          <TextInput
            accessibilityLabel="Your question for Ren"
            maxLength={MAX_QUESTION}
            multiline
            onChangeText={setText}
            placeholder="Ask about your wallet"
            placeholderTextColor={color.dim}
            selectionColor={color.accent}
            style={{
              borderColor: color.line,
              borderWidth: 2,
              color: color.text,
              flex: 1,
              fontFamily: font.regular,
              fontSize: 15,
              maxHeight: 110,
              minHeight: 44,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
            value={text}
          />
          <PixelButton disabled={!text.trim() || ask.isPending} label="Ask" onPress={() => send(text)} size="sm" />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}

function RenSays({ animate = false, text, thinking = false }: { animate?: boolean; text: string; thinking?: boolean }) {
  return (
    <View style={{ marginRight: 28 }}>
      <NamePlate edge={color.accent} label="Ren" />
      <PixelBox edge={color.accent}>
        {thinking ? (
          <Txt tone="muted" variant="body">
            {text}
          </Txt>
        ) : (
          <Typewriter
            animate={animate}
            style={{ color: color.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22 }}
            text={text}
          />
        )}
      </PixelBox>
    </View>
  )
}

function Bubble({ fresh, turn }: { fresh: boolean; turn: ChatTurn }) {
  if (turn.role === 'assistant') return <RenSays animate={fresh} text={turn.content} />
  return (
    <View style={{ alignItems: 'flex-end', marginLeft: 44 }}>
      <NamePlate align="right" edge={color.textSoft} label="You" />
      <PixelBox edge={color.textSoft} fill={color.surfaceHigh} style={{ alignSelf: 'stretch' }}>
        <Txt variant="body">{turn.content}</Txt>
      </PixelBox>
    </View>
  )
}
