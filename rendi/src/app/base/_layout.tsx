import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'

export default function BaseLayout() {
  const { backgroundColor, navigationHeaderOptions } = useTheme()

  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor }, gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Base' }} />
    </Stack>
  )
}
