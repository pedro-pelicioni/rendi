import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'

export default function SettingsLayout() {
  const { backgroundColor, navigationHeaderOptions } = useTheme()

  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor }, gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Profile' }} />
      <Stack.Screen name="cluster" options={{ title: 'Cluster' }} />
      <Stack.Screen name="wallet-tools" options={{ title: 'Wallet tools' }} />
    </Stack>
  )
}
