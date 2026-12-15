import Constants from 'expo-constants'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Pressable, ScrollView, Text, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { requestNotifications, sendBriefingNow } from '@/features/briefing/data-access/notifications'
import { $fills, $plan, lastWallet } from '@/features/plan/data-access/plan-store'
import { api } from '@/features/shared/data-access/api'
import { Attribution } from '@/features/shared/ui/pocket-ui'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import packageJson from '../../../package.json'

export function SettingsFeatureEntry() {
  const { tintColor } = useTheme()
  const wallet = useMobileWallet()
  const appName = Constants.expoConfig?.name ?? 'Rendi'
  const appVersion = packageJson.version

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
    <ScrollView className="flex-1 bg-white dark:bg-black" contentContainerClassName="gap-6 px-4 py-2 pb-10">
      <Card className="gap-3 p-5">
        <View className="flex-row items-center gap-2">
          <Ionicons color={tintColor} name="notifications-outline" size={22} />
          <Card.Title className="flex-1 text-xl font-bold">Morning briefing</Card.Title>
        </View>
        <Card.Description className="leading-relaxed">
          Rendi sends it every day at the time you chose in Daily buy. Send one now to see what it looks like.
        </Card.Description>
        <Button isDisabled={testBriefing.isPending} variant="outline" onPress={() => testBriefing.mutate()}>
          {testBriefing.isPending ? 'Building your briefing…' : 'Send a test briefing'}
        </Button>
        {testBriefing.isError ? (
          <Text className="text-sm text-red-600 dark:text-red-400">{testBriefing.error.message}</Text>
        ) : null}
        {testBriefing.isSuccess ? (
          <Text className="text-sm text-neutral-600 dark:text-neutral-300">Sent. Pull down your notifications.</Text>
        ) : null}
      </Card>

      <SettingsLink
        description="RPC and wallet authorization target."
        href="/settings/cluster"
        icon="server-outline"
        tintColor={tintColor}
        title="Cluster"
      />
      <SettingsLink
        description="Sign a message or sign in with your wallet."
        href="/tools"
        icon="construct-outline"
        tintColor={tintColor}
        title="Wallet tools"
      />
      <ShellUiThemeSwitcher />

      <View className="items-center gap-2 py-3">
        <Attribution />
        <Text className="text-center text-muted">{`${appName} v${appVersion}`}</Text>
      </View>
    </ScrollView>
  )
}

function SettingsLink({
  description,
  href,
  icon,
  tintColor,
  title,
}: {
  description: string
  href: '/settings/cluster' | '/tools'
  icon: 'construct-outline' | 'server-outline'
  tintColor: string
  title: string
}) {
  return (
    <Link asChild href={href}>
      <Pressable accessibilityRole="button">
        <Card className="gap-2 p-5">
          <View className="flex-row items-center gap-2">
            <Ionicons color={tintColor} name={icon} size={22} />
            <Card.Title className="flex-1 text-xl font-bold">{title}</Card.Title>
            <Ionicons color={tintColor} name="chevron-forward" size={18} />
          </View>
          <Card.Description className="leading-relaxed">{description}</Card.Description>
        </Card>
      </Pressable>
    </Link>
  )
}
