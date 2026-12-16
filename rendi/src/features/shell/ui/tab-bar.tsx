import Ionicons from '@expo/vector-icons/Ionicons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import type { ComponentProps } from 'react'
import { useEffect, useState } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useGameEvents } from '@/features/game/data-access/game-store'
import { chestState } from '@/features/game/data-access/quest-logic'
import { isDue } from '@/features/plan/data-access/plan-logic'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { color, EDGE, font } from '@/features/shared/ui/theme'

type IconName = ComponentProps<typeof Ionicons>['name']

const TABS: Record<string, { icon: IconName; iconOn: IconName; label: string }> = {
  '(wallet)': { icon: 'map-outline', iconOn: 'map', label: 'World' },
  quests: { icon: 'flag-outline', iconOn: 'flag', label: 'Quests' },
  ren: { icon: 'chatbubble-ellipses-outline', iconOn: 'chatbubble-ellipses', label: 'Ren' },
}

export function TabBar({ emitter, navigateToTab, state }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const plan = usePlan()
  const fills = useFills()
  const events = useGameEvents()
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  if (keyboardOpen) return null
  // A dot on World while today's buy waits, and on Quests while today's chest is ready to open.
  const now = new Date()
  const dot: Record<string, boolean> = {
    '(wallet)': isDue(plan, fills, now),
    quests: chestState(events, fills, now).state === 'ready',
  }

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const tab = TABS[route.name]
        if (!tab) return null
        const focused = state.index === index
        const ink = focused ? color.accent : color.muted
        return (
          <Pressable
            accessibilityLabel={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            key={route.key}
            onPress={() => {
              const event = emitter.emit({ canPreventDefault: true, target: route.key, type: 'tabPress' })
              if (!focused && !event.defaultPrevented) navigateToTab(route.key)
            }}
            style={styles.item}
          >
            <View>
              <Ionicons color={ink} name={focused ? tab.iconOn : tab.icon} size={22} />
              {dot[route.name] ? <View style={styles.dot} /> : null}
            </View>
            <Text style={[styles.label, { color: ink }]}>{tab.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: color.bg,
    borderTopColor: color.lineSoft,
    borderTopWidth: EDGE,
    flexDirection: 'row',
    paddingTop: 10,
  },
  dot: {
    backgroundColor: color.accent,
    borderColor: color.bg,
    borderWidth: 2,
    height: 10,
    position: 'absolute',
    right: -5,
    top: -3,
    width: 10,
  },
  item: { alignItems: 'center', flex: 1, gap: 4, minHeight: 48, justifyContent: 'center' },
  label: { fontFamily: font.pixel, fontSize: 13 },
})
