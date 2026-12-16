import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'

export default function WorldLayout() {
  const { backgroundColor, navigationHeaderOptions } = useTheme()

  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor }, gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'World' }} />
      <Stack.Screen name="keep" options={{ title: 'Your Keep' }} />
      <Stack.Screen name="forge" options={{ title: 'Forge Hills' }} />
      <Stack.Screen name="radar" options={{ title: 'Radar Tower' }} />
      <Stack.Screen name="earn" options={{ title: 'Markets' }} />
      <Stack.Screen name="deposit" options={{ title: 'Deposit' }} />
      <Stack.Screen name="review" options={{ title: 'Today’s buy' }} />
      <Stack.Screen name="activity" options={{ title: 'Activity' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile' }} />
      <Stack.Screen name="cluster" options={{ title: 'Cluster' }} />
      <Stack.Screen name="wallet-tools" options={{ title: 'Wallet tools' }} />
    </Stack>
  )
}
