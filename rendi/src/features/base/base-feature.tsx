import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'

import { IsoBase, type PlotId, type PlotState } from '@/features/base/ui/iso-base'
import { achievements, FORGE_STEPS, SHIELD_STEPS, stepLevel } from '@/features/game/data-access/game-logic'
import { useGame } from '@/features/game/data-access/game-store'
import { useDeposits } from '@/features/investor/data-access/deposit-store'
import { vaultState } from '@/features/investor/data-access/vault'
import { VaultPanel } from '@/features/investor/ui/vault-panel'
import { useRen } from '@/features/game/data-access/use-ren'
import { RenSheet } from '@/features/game/ui/ren'
import { usePlan } from '@/features/plan/data-access/plan-store'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { formatTime, formatUsd } from '@/features/shared/data-access/format'
import {
  Figure,
  GhostButton,
  LevelChip,
  Panel,
  PrimaryButton,
  Screen,
  ScreenTitle,
  SectionTitle,
  Tag,
  Txt,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { pinRenWidget } from '@/features/widgets/update-widgets'
import { useSkrName } from '@/features/wallet/data-access/use-skr-name'

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

const SOON: Record<'autopilot' | 'radar', { name: string; text: string }> = {
  autopilot: {
    name: 'Autopilot',
    text: 'Let Rendi make the daily buy for you on the days you cannot, from a small budget you set and can take back at any time.',
  },
  radar: {
    name: 'Radar',
    text: 'Trending and newly listed Solana pools from CoinGecko, passed through the same safety check as your daily buy.',
  },
}

export function BaseFeature() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const plan = usePlan()
  const game = useGame()
  const [selected, setSelected] = useState<PlotId>('forge')
  const [pinHelp, setPinHelp] = useState(false)
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const skr = useSkrName(address ?? null)
  const ren = useRen(Boolean(address && seeker.data))

  const forge = stepLevel(game.buys, FORGE_STEPS)
  const reviewed = game.buys + game.shields
  const shield = stepLevel(reviewed, SHIELD_STEPS)
  const forgeOn = Boolean(plan?.enabled)
  const vault = vaultState(useDeposits(), currentTime())

  const plots: PlotState[] = [
    { id: 'forge', level: forge.level, name: 'Forge', status: forgeOn ? 'on' : 'off' },
    { id: 'shield', level: shield.level, name: 'Shield', status: 'on' },
    { id: 'radar', name: SOON.radar.name, status: 'soon' },
    {
      badge: vault.open ? undefined : 'Locked',
      id: 'vault',
      level: vault.level,
      name: 'Vault',
      status: vault.open ? 'on' : 'off',
    },
    { id: 'autopilot', name: SOON.autopilot.name, status: 'soon' },
  ]
  const earned = achievements(game, {
    hasSkrName: Boolean(address && skr.data),
    isSeeker: Boolean(address && seeker.data),
  })

  return (
    <Screen inset>
      <ScreenTitle right={<LevelChip level={game.level} />} title="Base" />

      <RenSheet game={game} ren={ren} />
      {Platform.OS === 'android' ? (
        <View style={{ gap: 8 }}>
          <GhostButton
            icon="apps-outline"
            label="Put Ren on your home screen"
            onPress={() => void pinRenWidget().then((asked) => setPinHelp(!asked))}
          />
          {pinHelp ? (
            <Txt tone="muted" variant="small">
              Your launcher did not open the prompt. Long-press an empty spot on the home screen, tap Widgets, and find
              Rendi.
            </Txt>
          ) : null}
        </View>
      ) : null}

      <IsoBase onSelect={setSelected} plots={plots} selected={selected} />

      {selected === 'forge' ? (
        <Panel tone={forgeOn ? 'accent' : 'plain'}>
          <SectionTitle right={<Tag label={`Level ${forge.level}`} tone={forgeOn ? 'accent' : 'muted'} />}>
            Forge
          </SectionTitle>
          <Txt variant="title">
            {forgeOn && plan ? `${formatUsd(plan.amountUsd)} of ${plan.buySymbol} every day` : 'The forge is cold'}
          </Txt>
          <Txt tone="soft" variant="small">
            {forgeOn && plan
              ? `Your daily buy, ready at ${formatTime(plan.hour, plan.minute)}. You have signed ${game.buys} ${game.buys === 1 ? 'buy' : 'buys'}.${forge.next ? ` Level ${forge.level + 1} at ${forge.next}.` : ''}`
              : 'It runs your daily buy. Choose a token and an amount to light it.'}
          </Txt>
          {forgeOn ? (
            <GhostButton label="Change the daily buy" onPress={() => router.navigate('/plan')} />
          ) : (
            <PrimaryButton label="Set up the daily buy" onPress={() => router.navigate('/plan')} />
          )}
        </Panel>
      ) : null}

      {selected === 'shield' ? (
        <Panel>
          <SectionTitle right={<Tag label={`Level ${shield.level}`} />}>Shield</SectionTitle>
          <Txt variant="title">Checks every buy before you sign</Txt>
          <Txt tone="soft" variant="small">
            Rendi runs each transaction against the network first, reads what would really leave and enter your wallet,
            and compares the price with CoinGecko. If something is off, it refuses to send it to your wallet.
          </Txt>
          <View style={{ flexDirection: 'row', gap: 28 }}>
            <View>
              <Figure size="lg">{reviewed}</Figure>
              <Txt tone="muted" variant="small">
                reviewed
              </Txt>
            </View>
            <View>
              <Figure size="lg" tone={game.shields > 0 ? 'down' : 'text'}>
                {game.shields}
              </Figure>
              <Txt tone="muted" variant="small">
                refused
              </Txt>
            </View>
          </View>
          {shield.next ? (
            <Txt tone="dim" variant="small">{`Level ${shield.level + 1} at ${shield.next} reviews.`}</Txt>
          ) : null}
        </Panel>
      ) : null}

      {selected === 'vault' ? <VaultPanel address={address} vault={vault} /> : null}

      {selected === 'radar' || selected === 'autopilot' ? (
        <Panel>
          <SectionTitle right={<Tag label="Coming soon" />}>{SOON[selected].name}</SectionTitle>
          <Txt tone="soft" variant="small">
            {SOON[selected].text}
          </Txt>
          <Txt tone="dim" variant="small">
            Not built yet. This plot is here so you know what is planned.
          </Txt>
        </Panel>
      ) : null}

      <Panel>
        <SectionTitle right={<Figure size="sm" tone="muted">{`${game.xp} XP`}</Figure>}>
          Where your XP came from
        </SectionTitle>
        {game.lines.length > 0 ? (
          <View style={{ gap: 10 }}>
            {game.lines.map((line) => (
              <View key={line.label} style={{ alignItems: 'baseline', flexDirection: 'row', gap: 12 }}>
                <Txt style={{ flex: 1 }} tone="soft" variant="small">
                  {line.count > 1 ? `${line.label} (${line.count})` : line.label}
                </Txt>
                <Figure size="sm" tone="muted">{`+${line.xp}`}</Figure>
              </View>
            ))}
          </View>
        ) : (
          <Txt tone="muted" variant="small">
            XP comes from what you actually do here: signing your daily buy, checking a token, opening your briefing.
          </Txt>
        )}
      </Panel>

      <Panel>
        <SectionTitle
          right={
            <Figure
              size="sm"
              tone="muted"
            >{`${earned.filter((item) => item.earned).length} / ${earned.length}`}</Figure>
          }
        >
          Achievements
        </SectionTitle>
        {earned.map((item) => (
          <View key={item.id} style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <Ionicons
              color={item.earned ? color.accent : color.line}
              name={item.earned ? 'ribbon' : 'ribbon-outline'}
              size={20}
            />
            <View style={{ flex: 1 }}>
              <Txt tone={item.earned ? 'text' : 'muted'} variant="heading">
                {item.title}
              </Txt>
              <Txt tone={item.earned ? 'muted' : 'dim'} variant="small">
                {item.text}
              </Txt>
            </View>
          </View>
        ))}
      </Panel>

      <Txt tone="dim" variant="small">
        XP and levels are a record of what you did in Rendi. They are kept on this phone, have no money value and cannot
        be traded.
      </Txt>
    </Screen>
  )
}
