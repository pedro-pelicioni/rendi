import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { logEvent } from '@/features/game/data-access/game-store'
import type { RenMood } from '@/features/game/data-access/ren'
import { RenSprite } from '@/features/game/ui/ren'
import {
  type Answers,
  PROFILES,
  profileFor,
  profileReason,
  QUESTIONS,
} from '@/features/investor/data-access/investor-profile'
import { $investor, finishOnboarding, saveInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { ClassEmblem } from '@/features/investor/ui/emblem'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import { TokenVerdict } from '@/features/plan/ui/token-verdict'
import { Figure, GhostButton, PixelMeter, PixelText, PrimaryButton, Txt } from '@/features/shared/ui/kit'
import { color, radius } from '@/features/shared/ui/theme'

/**
 * The first open: a welcome, a three-card tour, four questions for the investor profile, and the result with the
 * best yield for that profile. Shown once, over the app, until the person enters it.
 */
const TOUR = 3
const FIRST_QUESTION = 1 + TOUR
const RESULT = FIRST_QUESTION + QUESTIONS.length

export function OnboardingFeature() {
  const insets = useSafeAreaInsets()
  // Someone retaking the profile goes straight to the questions.
  const [retake] = useState(() => $investor.get() !== null)
  const [step, setStep] = useState(retake ? FIRST_QUESTION : 0)
  const [answers, setAnswers] = useState<Answers>({})
  const busy = useRef(false)

  // Android's back button steps back through the flow instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (retake && step === FIRST_QUESTION) {
        finishOnboarding()
        return true
      }
      if (step === 0) return false
      setStep((current) => Math.max(0, current - 1))
      return true
    })
    return () => sub.remove()
  }, [retake, step])

  const profile = profileFor(answers)
  const saved = useRef(false)
  useEffect(() => {
    if (step !== RESULT || saved.current) return
    saved.current = true
    saveInvestor({ answers, at: new Date().toISOString(), id: profile })
    logEvent('profile')
  }, [answers, profile, step])

  function answer(questionIndex: number, option: number) {
    if (busy.current) return
    busy.current = true
    void Haptics.selectionAsync().catch(() => undefined)
    setAnswers((current) => ({ ...current, [QUESTIONS[questionIndex].id]: option }))
    // A short pause shows the choice before the next question slides in.
    setTimeout(() => {
      busy.current = false
      setStep((current) => current + 1)
    }, 260)
  }

  const inTour = step >= 1 && step <= TOUR
  const question = step >= FIRST_QUESTION && step < RESULT ? step - FIRST_QUESTION : null

  return (
    <View style={[StyleSheet.absoluteFill, styles.root, { paddingBottom: insets.bottom + 16, paddingTop: insets.top }]}>
      <View style={styles.top}>
        {retake && step === FIRST_QUESTION ? (
          <Pressable accessibilityLabel="Close" hitSlop={12} onPress={finishOnboarding} style={styles.topButton}>
            <Ionicons color={color.text} name="close" size={24} />
          </Pressable>
        ) : step > 0 && step < RESULT ? (
          <Pressable accessibilityLabel="Back" hitSlop={12} onPress={() => setStep(step - 1)} style={styles.topButton}>
            <Ionicons color={color.text} name="chevron-back" size={24} />
          </Pressable>
        ) : (
          <View style={styles.topButton} />
        )}
        {question !== null ? (
          <View style={{ flex: 1, gap: 6 }}>
            <Txt tone="muted" variant="label">{`Question ${question + 1} of ${QUESTIONS.length}`}</Txt>
            <PixelMeter segments={QUESTIONS.length} value={(question + 1) / QUESTIONS.length} />
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {step < FIRST_QUESTION ? (
          <Pressable hitSlop={12} onPress={() => setStep(FIRST_QUESTION)} style={styles.topButton}>
            <Txt tone="muted" variant="label">
              Skip
            </Txt>
          </Pressable>
        ) : (
          <View style={styles.topButton} />
        )}
      </View>

      {/* A new key on each step replays the entrance, so every card slides in. */}
      <Animated.View entering={FadeInDown.duration(360)} key={step} style={{ flex: 1 }}>
        {step === 0 ? <Welcome onStart={() => setStep(1)} /> : null}
        {inTour ? <TourCard index={step - 1} onNext={() => setStep(step + 1)} /> : null}
        {question !== null ? (
          <QuestionCard
            chosen={answers[QUESTIONS[question].id]}
            index={question}
            onChoose={(option) => answer(question, option)}
          />
        ) : null}
        {step === RESULT ? (
          <Result answers={answers} firstTime={!retake} onRetake={() => setStep(FIRST_QUESTION)} />
        ) : null}
      </Animated.View>
    </View>
  )
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <View style={styles.page}>
      <View style={[styles.center, styles.middle]}>
        <RenSprite mood="lit" size={210} />
        <PixelText size={44} tone="accent">
          Rendi
        </PixelText>
        <Txt style={styles.centerText} variant="display">
          Grow a little every day.
        </Txt>
        <Txt style={styles.centerText} tone="muted">
          One small buy a day, checked before you sign. Ren, your dragon, grows with the habit.
        </Txt>
      </View>
      <View style={{ gap: 12 }}>
        <PrimaryButton label="Start" onPress={onStart} />
        <Txt style={styles.centerText} tone="dim" variant="small">
          Rendi never holds your keys or your funds.
        </Txt>
      </View>
    </View>
  )
}

const CARDS: { body: string; mood: RenMood; title: string; visual: () => ReactNode }[] = [
  {
    body: 'Pick a token and a small amount. Each morning Rendi prepares the buy, and you approve it in your wallet.',
    mood: 'lit',
    title: 'One small buy a day',
    visual: () => <WeekStrip />,
  },
  {
    body: 'Every buy is simulated first. Fake tokens, thin markets and bad prices are refused before you sign.',
    mood: 'guard',
    title: 'Checked before you sign',
    visual: () => (
      <TokenVerdict
        check={{
          headline: {
            label: 'Fake USDC',
            text: 'This token copies the name of USDC. It is almost certainly a scam.',
            tone: 'danger',
          },
          verdict: 'block',
        }}
      />
    ),
  },
  {
    body: 'Dollars sitting still can earn. Rendi ranks lending and staking on Solana for your profile, with the risk in plain words.',
    mood: 'happy',
    title: 'Idle dollars can earn',
    visual: () => <RateRows />,
  },
]

function TourCard({ index, onNext }: { index: number; onNext: () => void }) {
  const card = CARDS[index]
  return (
    <View style={styles.page}>
      <View style={[styles.center, styles.middle, { gap: 22 }]}>
        <RenSprite mood={card.mood} size={150} />
        <View style={{ alignSelf: 'stretch' }}>{card.visual()}</View>
        <View style={{ gap: 8 }}>
          <Txt style={styles.centerText} variant="display">
            {card.title}
          </Txt>
          <Txt style={styles.centerText} tone="muted">
            {card.body}
          </Txt>
        </View>
      </View>
      <View style={{ gap: 18 }}>
        <View style={styles.dots}>
          {CARDS.map((item, dot) => (
            <View
              key={item.title}
              style={[styles.dot, dot === index && { backgroundColor: color.accent, width: 22 }]}
            />
          ))}
        </View>
        <PrimaryButton label={index === CARDS.length - 1 ? 'Find my profile' : 'Continue'} onPress={onNext} />
      </View>
    </View>
  )
}

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Seven days lighting up one after another: the habit, in one look. */
function WeekStrip() {
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {DAYS.map((day, index) => (
        <DayBlock day={day} index={index} key={index} />
      ))}
    </View>
  )
}

function DayBlock({ day, index }: { day: string; index: number }) {
  const lit = useSharedValue(0)
  useEffect(() => {
    lit.value = withDelay(250 + index * 140, withTiming(1, { duration: 220 }))
  }, [index, lit])
  const fill = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.6 + lit.value * 0.4 }] }))
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View style={styles.dayBox}>
        <Animated.View style={[styles.dayFill, fill]} />
      </View>
      <PixelText size={12} tone="muted">
        {day}
      </PixelText>
    </View>
  )
}

/** Typical rates on Solana's largest markets, checked on 16 December 2026. */
function RateRows() {
  const rows = [
    { apy: '3–4%', name: 'Dollar lending', risk: 'low' as const },
    { apy: '5–6%', name: 'SOL staking', risk: 'medium' as const },
    { apy: '8%+', name: 'Curated vaults', risk: 'high' as const },
  ]
  return (
    <View style={styles.rateBox}>
      {rows.map((row) => (
        <View key={row.name} style={styles.rateRow}>
          <Txt style={{ flex: 1 }} variant="heading">
            {row.name}
          </Txt>
          <RiskTag risk={row.risk} />
          <Figure style={{ minWidth: 56, textAlign: 'right' }} tone="accent">
            {row.apy}
          </Figure>
        </View>
      ))}
      <Txt tone="dim" variant="small">
        Typical yearly rates in December 2026. They change every day.
      </Txt>
    </View>
  )
}

function QuestionCard({
  chosen,
  index,
  onChoose,
}: {
  chosen: number | undefined
  index: number
  onChoose: (option: number) => void
}) {
  const question = QUESTIONS[index]
  return (
    <ScrollView contentContainerStyle={{ gap: 22, paddingTop: 24 }} style={{ paddingHorizontal: 20 }}>
      <Txt variant="display">{question.title}</Txt>
      <View style={{ gap: 12 }}>
        {question.options.map((option, optionIndex) => {
          const selected = chosen === optionIndex
          return (
            <Animated.View entering={FadeInDown.delay(80 + optionIndex * 70).duration(320)} key={option.label}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChoose(optionIndex)}
                style={({ pressed }) => [
                  styles.option,
                  selected && styles.optionOn,
                  pressed && { transform: [{ scale: 0.98 }] },
                ]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt variant="title">{option.label}</Txt>
                  <Txt tone="muted" variant="small">
                    {option.detail}
                  </Txt>
                </View>
                <View style={[styles.radio, selected && styles.radioOn]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            </Animated.View>
          )
        })}
      </View>
    </ScrollView>
  )
}

function Result({ answers, firstTime, onRetake }: { answers: Answers; firstTime: boolean; onRetake: () => void }) {
  const wallet = useMobileWallet()
  const [connecting, setConnecting] = useState(false)
  const profile = profileFor(answers)
  const info = PROFILES[profile]
  const reason = profileReason(answers)

  async function connect() {
    setConnecting(true)
    try {
      await wallet.connect()
      finishOnboarding()
    } catch {
      // The wallet was closed or refused: stay here, the button still works.
    } finally {
      setConnecting(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={{ gap: 22, paddingBottom: 8, paddingHorizontal: 20, paddingTop: 8 }}>
      <View style={[styles.center, { gap: 8 }]}>
        <Animated.View entering={ZoomIn.delay(120).springify()}>
          <ClassEmblem profile={profile} size={128} />
        </Animated.View>
        <Txt tone="muted" variant="small">
          Your class
        </Txt>
        <PixelText size={40} tone="accent">
          {info.klass}
        </PixelText>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
          <Txt variant="heading">{`${info.name} profile`}</Txt>
          {firstTime ? (
            <Animated.View entering={FadeIn.delay(700)}>
              <Figure size="sm" tone="accent">
                +15 XP
              </Figure>
            </Animated.View>
          ) : null}
        </View>
        <Txt style={styles.centerText} tone="muted">
          {info.line}
        </Txt>
        {reason ? (
          <Txt style={styles.centerText} tone="dim" variant="small">
            {reason}
          </Txt>
        ) : null}
      </View>

      <BestPick klass={info.klass} profile={profile} />

      <View style={{ gap: 10 }}>
        {wallet.account ? (
          <PrimaryButton label="Enter Rendi" onPress={finishOnboarding} />
        ) : (
          <>
            <PrimaryButton
              disabled={connecting}
              label={connecting ? 'Opening your wallet…' : 'Connect wallet'}
              onPress={() => void connect()}
            />
            <GhostButton label="Look around first" onPress={finishOnboarding} />
          </>
        )}
        <GhostButton icon="refresh" label="Answer again" onPress={onRetake} />
        <Txt style={styles.centerText} tone="dim" variant="small">
          A starting point, not financial advice. You can retake it any time in Profile.
        </Txt>
      </View>
    </ScrollView>
  )
}

/** The live best yield for this profile, so the result ends on something real. */
function BestPick({ klass, profile }: { klass: string; profile: ReturnType<typeof profileFor> }) {
  const yields = useYields(profile)
  const pick = yields.data?.pools.find((pool) => pool.id === yields.data?.pick)
  if (yields.isError) return null
  return (
    <View style={styles.pick}>
      <Txt tone="muted" variant="label">{`Best match for a ${klass} today`}</Txt>
      {!pick ? (
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10, paddingVertical: 8 }}>
          <ActivityIndicator color={color.accent} />
          <Txt tone="muted" variant="small">
            Ranking yields on Solana…
          </Txt>
        </View>
      ) : (
        <Animated.View entering={FadeIn.duration(300)} style={{ gap: 8 }}>
          <View style={{ alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt numberOfLines={1} variant="title">
                {pick.project}
              </Txt>
              <Txt numberOfLines={1} tone="muted" variant="small">{`${pick.detail} · ${pick.symbol}`}</Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Figure size="lg" tone="accent">
                {formatApy(pick.apy)}
              </Figure>
              <Txt tone="dim" variant="small">
                a year, varies
              </Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <RiskTag risk={pick.risk} />
          </View>
          <Txt tone="soft" variant="small">
            {pick.why}
          </Txt>
          <Txt tone="dim" variant="small">
            {yields.data?.attribution}
          </Txt>
        </Animated.View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 14 },
  middle: { flex: 1, justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  dayBox: {
    backgroundColor: color.surfaceHigh,
    borderColor: color.line,
    borderWidth: 1,
    height: 34,
    padding: 3,
    width: 34,
  },
  dayFill: { backgroundColor: color.accent, flex: 1 },
  dot: { backgroundColor: color.line, borderRadius: 4, height: 8, width: 8 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  option: {
    alignItems: 'center',
    backgroundColor: color.surface,
    borderColor: color.line,
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 14,
    padding: 18,
  },
  optionOn: { backgroundColor: color.accentWash, borderColor: color.accent },
  page: { flex: 1, justifyContent: 'space-between', paddingBottom: 4, paddingHorizontal: 20, paddingTop: 8 },
  pick: {
    backgroundColor: color.surface,
    borderColor: color.line,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 6,
    padding: 16,
  },
  radio: {
    alignItems: 'center',
    borderColor: color.dim,
    borderWidth: 2,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  radioDot: { backgroundColor: color.accent, height: 10, width: 10 },
  radioOn: { borderColor: color.accent },
  rateBox: {
    backgroundColor: color.surface,
    borderColor: color.line,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  rateRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  root: { backgroundColor: color.bg, zIndex: 10 },
  top: { alignItems: 'center', flexDirection: 'row', gap: 12, height: 56, paddingHorizontal: 12 },
  topButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
})
