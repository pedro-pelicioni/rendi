import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { PROFILES } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { ClassEmblem } from '@/features/investor/ui/emblem'
import { useToast } from 'heroui-native/toast'
import type { ComponentProps } from 'react'
import { useState } from 'react'
import { Platform, Pressable, Switch, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { requestNotifications, sendBriefingNow } from '@/features/briefing/data-access/notifications'
import { useGame } from '@/features/game/data-access/game-store'
import { useRen } from '@/features/game/data-access/use-ren'
import { RenSheet } from '@/features/game/ui/ren'
import { $fills, $plan, lastWallet } from '@/features/plan/data-access/plan-store'
import { api } from '@/features/shared/data-access/api'
import { play, setSoundOn, useSoundOn } from '@/features/shared/data-access/sound'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { Attribution, Divider, Figure, GhostButton, Notice, Panel, Screen, Tag, Txt } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { useSignedInAt } from '@/features/wallet/data-access/sign-in-store'
import { useSkrName } from '@/features/wallet/data-access/use-skr-name'
import { pinRenWidget, updateWidgets } from '@/features/widgets/update-widgets'
import { clearWalletForWidget } from '@/features/widgets/widget-data'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import packageJson from '../../../package.json'

export function SettingsFeatureEntry() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const game = useGame()
  const address = wallet.account?.address
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const ren = useRen(Boolean(address && seeker.data))
  const appName = Constants.expoConfig?.name ?? 'Rendi'

  // Sends the real morning briefing right now, so nobody has to wait until tomorrow to see it.
  const testBriefing = useMutation({
    mutationFn: async () => {
      const address = wallet.account?.address ?? lastWallet()
      if (!address) throw new Error('Connect a wallet first.')
      if (!(await requestNotifications()))
        throw new Error('Notifications are turned off for Rendi in Android settings.')
      const briefing = await api.briefing(address)
      await sendBriefingNow(buildNotificationContent(briefing.notification, $plan.get(), $fills.get(), new Date()))
    },
  })

  return (
    <Screen>
      <RenSheet game={game} ren={ren} />
      <WidgetButton />

      {wallet.account ? (
        <WalletPanel account={wallet.account} disconnect={wallet.disconnect} level={game.level} />
      ) : (
        <Panel>
          <Txt tone="soft" variant="small">
            Connect a wallet to see your numbers and keep your progress.
          </Txt>
          <WalletUiConnectButton connect={wallet.connect} />
        </Panel>
      )}

      <InvestorPanel />

      <Panel>
        <View style={{ gap: 4 }}>
          <Txt variant="heading">Morning briefing</Txt>
          <Txt tone="muted" variant="small">
            Ren sends it every morning at the time you chose in the Forge. Send one now to see what it looks like.
          </Txt>
        </View>
        <GhostButton
          disabled={testBriefing.isPending}
          icon="notifications-outline"
          label={testBriefing.isPending ? 'Building your briefing…' : 'Send a test briefing'}
          onPress={() => testBriefing.mutate()}
        />
        {testBriefing.isError ? <Notice text={testBriefing.error.message} title="Not sent" /> : null}
        {testBriefing.isSuccess ? (
          <Txt tone="up" variant="small">
            Sent. Pull down your notifications.
          </Txt>
        ) : null}
      </Panel>

      <SoundPanel />

      <Panel style={{ gap: 0, paddingVertical: 4 }}>
        <LinkRow
          icon="server-outline"
          onPress={() => router.navigate('/cluster')}
          text="Which Solana network the app reads and signs on."
          title="Cluster"
        />
        <Divider />
        <LinkRow
          icon="construct-outline"
          onPress={() => router.navigate('/wallet-tools')}
          text="Sign a message or sign in with your wallet."
          title="Wallet tools"
        />
      </Panel>

      <View style={{ alignItems: 'center', gap: 6, paddingTop: 4 }}>
        <Attribution />
        <Txt tone="dim" variant="small">{`${appName} v${packageJson.version}`}</Txt>
      </View>
    </Screen>
  )
}

function WalletPanel({
  account,
  disconnect,
  level,
}: {
  account: Account
  disconnect: () => Promise<void>
  level: number
}) {
  const { toast } = useToast()
  const { data: skrName } = useSkrName(account.address)
  const { data: isSeeker } = useHasSeekerGenesisToken(account.address)
  const signedInAt = useSignedInAt(account.address)
  const leave = useMutation({
    mutationFn: async () => {
      await disconnect()
      // The widgets stop showing this wallet's value once it is disconnected.
      clearWalletForWidget()
      void updateWidgets()
    },
    onError: (error) =>
      toast.show({
        description: formatError(error),
        label: 'Could not disconnect wallet',
        placement: 'bottom',
        variant: 'danger',
      }),
  })

  return (
    <Panel>
      <View style={{ gap: 2 }}>
        <Txt numberOfLines={1} variant="title">
          {skrName ?? account.label ?? 'Wallet'}
        </Txt>
        <Figure size="sm" tone="muted">
          {ellipsify(account.address, 6)}
        </Figure>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Tag label={`Level ${level}`} tone="accent" />
        {isSeeker ? <Tag label="Seeker verified" tone="up" /> : null}
        {signedInAt ? <Tag label="Signed in" /> : null}
      </View>
      <GhostButton
        disabled={leave.isPending}
        icon="power"
        label="Disconnect"
        onPress={() => leave.mutate()}
        tone="down"
      />
    </Panel>
  )
}

function LinkRow({
  icon,
  onPress,
  text,
  title,
}: {
  icon: ComponentProps<typeof Ionicons>['name']
  onPress: () => void
  text: string
  title: string
}) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [
        { alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 68, paddingVertical: 12 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons color={color.textSoft} name={icon} size={20} />
      <View style={{ flex: 1 }}>
        <Txt variant="heading">{title}</Txt>
        <Txt tone="muted" variant="small">
          {text}
        </Txt>
      </View>
      <Ionicons color={color.dim} name="chevron-forward" size={18} />
    </Pressable>
  )
}

/** The investor profile from the first open, and a way to take it again. */
function InvestorPanel() {
  const router = useRouter()
  const investor = useInvestor()
  const info = investor ? PROFILES[investor.id] : null
  return (
    <Panel>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
        {investor ? <ClassEmblem profile={investor.id} size={48} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="heading">{info ? `${info.klass} · ${info.name} profile` : 'Investor profile'}</Txt>
          <Txt tone="muted" variant="small">
            {info ? info.shows : 'Four questions decide which yields Rendi shows you.'}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <GhostButton icon="refresh" label={investor ? 'Retake' : 'Take it'} onPress={retakeProfile} />
        </View>
        {investor ? (
          <View style={{ flex: 1 }}>
            <GhostButton icon="trending-up" label="Markets" onPress={() => router.navigate('/earn')} />
          </View>
        ) : null}
      </View>
    </Panel>
  )
}

/** The 8-bit effects: on by default, never over the person's own music, and off for good with one switch. */
function SoundPanel() {
  const on = useSoundOn()
  return (
    <Panel>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="heading">Game sounds</Txt>
          <Txt tone="muted" variant="small">
            Coins, the shield and level ups. Quiet when the phone is on silent.
          </Txt>
        </View>
        <Switch
          accessibilityLabel="Game sounds"
          onValueChange={(next) => {
            setSoundOn(next)
            if (next) play('coin')
          }}
          thumbColor={on ? color.accent : color.muted}
          trackColor={{ false: color.line, true: color.accentWash }}
          value={on}
        />
      </View>
    </Panel>
  )
}

/** Ren on the phone's home screen: Android asks the launcher to place the widget. */
function WidgetButton() {
  const [help, setHelp] = useState(false)
  if (Platform.OS !== 'android') return null
  return (
    <View style={{ gap: 8 }}>
      <GhostButton
        icon="apps-outline"
        label="Put Ren on your home screen"
        onPress={() => void pinRenWidget().then((asked) => setHelp(!asked))}
      />
      {help ? (
        <Txt tone="muted" variant="small">
          Your launcher did not open the prompt. Long-press an empty spot on the home screen, tap Widgets, and find Rendi.
        </Txt>
      ) : null}
    </View>
  )
}
