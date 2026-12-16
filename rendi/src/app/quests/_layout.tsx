import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'

export default function QuestsLayout() {
  const { backgroundColor, navigationHeaderOptions } = useTheme()

  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor }, ...navigationHeaderOptions }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Quests' }} />
    </Stack>
  )
}
