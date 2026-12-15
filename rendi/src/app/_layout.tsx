import '../global.css'
// Registers the background refresh task at module scope, where Android expects to find it.
import '@/features/briefing/data-access/briefing-task'

import Ionicons from '@expo/vector-icons/Ionicons'
import { useLastNotificationResponse } from 'expo-notifications'
import { useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useRef } from 'react'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { useTheme } from '@/features/shell/data-access/use-theme'

export default function Layout() {
  return (
    <AppProviders>
      <NotificationRouter />
      <AppTabs />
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

function AppTabs() {
  const { backgroundColor, isDark, mutedColor, tintColor } = useTheme()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor },
        tabBarActiveTintColor: tintColor,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: mutedColor,
        tabBarStyle: {
          backgroundColor,
          borderTopColor: isDark ? '#1F2937' : '#E5E7EB',
        },
      }}
    >
      <Tabs.Screen
        name="(wallet)"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'sunny' : 'sunny-outline'} size={size} />
          ),
          title: 'Today',
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'repeat' : 'repeat-outline'} size={size} />
          ),
          title: 'Daily buy',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'settings' : 'settings-outline'} size={size} />
          ),
          title: 'Settings',
        }}
      />
      {/* Wallet tools (sign message, sign in) stay reachable from Settings, off the tab bar. */}
      <Tabs.Screen name="tools" options={{ href: null }} />
    </Tabs>
  )
}
