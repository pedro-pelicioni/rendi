import '../global.css'
// Registers the background refresh task at module scope, where Android expects to find it.
import '@/features/briefing/data-access/briefing-task'

import { Geist_400Regular, Geist_500Medium } from '@expo-google-fonts/geist'
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono'
import { PixelifySans_500Medium, PixelifySans_600SemiBold } from '@expo-google-fonts/pixelify-sans'
import { useFonts } from 'expo-font'
import { useLastNotificationResponse } from 'expo-notifications'
import { useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useRef } from 'react'
import { LogBox, View } from 'react-native'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { LevelUp } from '@/features/game/ui/level-up'
import { useOnboarded } from '@/features/investor/data-access/investor-store'
import { OnboardingFeature } from '@/features/onboarding/onboarding-feature'
import { color } from '@/features/shared/ui/theme'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { TabBar } from '@/features/shell/ui/tab-bar'
import { useWidgetSync } from '@/features/widgets/use-widget-sync'

// Development only: the emulator runs with animations off, which is expected.
LogBox.ignoreLogs(['[Reanimated] Reduced motion'])

export default function Layout() {
  // A failed font load must not block the app: it falls back to the system face.
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    GeistMono_400Regular,
    GeistMono_500Medium,
    PixelifySans_500Medium,
    PixelifySans_600SemiBold,
  })
  if (!fontsLoaded && !fontError) return <View style={{ backgroundColor: color.bg, flex: 1 }} />

  return (
    <AppProviders>
      <NotificationRouter />
      <AppTabs />
      <FirstOpen />
    </AppProviders>
  )
}

/** Tapping the morning briefing (or its "Review today's buy" button) opens the matching screen. */
function NotificationRouter() {
  const router = useRouter()
  const response = useLastNotificationResponse()
  const handled = useRef<string | null>(null)

  useEffect(() => {
    if (!response) return
    const id = `${response.notification.request.identifier}:${response.notification.date}`
    if (handled.current === id) return
    handled.current = id
    const url = response.notification.request.content.data?.url
    router.navigate(url === '/review' ? '/review' : '/')
  }, [response, router])

  return null
}

/** The onboarding covers the app on the first open, until the person enters it. */
function FirstOpen() {
  const onboarded = useOnboarded()
  return onboarded ? <LevelUp /> : <OnboardingFeature />
}

function AppTabs() {
  const { backgroundColor } = useTheme()
  useWidgetSync()

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor } }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="(wallet)" options={{ title: 'Home' }} />
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="plan" options={{ title: 'Missions' }} />
      <Tabs.Screen name="base" options={{ title: 'Base' }} />
      <Tabs.Screen name="settings" options={{ title: 'Profile' }} />
    </Tabs>
  )
}
