import Ionicons from '@expo/vector-icons/Ionicons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import type { ComponentProps } from 'react'
import { useEffect, useState } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { isDue } from '@/features/plan/data-access/plan-logic'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { color, font } from '@/features/shared/ui/theme'

type IconName = ComponentProps<typeof Ionicons>['name']

const TABS: Record<string, { icon: IconName; iconOn: IconName; label: string }> = {
  '(wallet)': { icon: 'grid-outline', iconOn: 'grid', label: 'Home' },
  base: { icon: 'cube-outline', iconOn: 'cube', label: 'Base' },
  map: { icon: 'map-outline', iconOn: 'map', label: 'Map' },
  plan: { icon: 'flag-outline', iconOn: 'flag', label: 'Missions' },
  settings: { icon: 'person-outline', iconOn: 'person', label: 'Profile' },
}

export function TabBar({ emitter, navigateToTab, state }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const plan = usePlan()
  const fills = useFills()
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
  // A dot on Home while today's buy is waiting to be reviewed.
  const due = isDue(plan, fills, new Date())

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
              {route.name === '(wallet)' && due ? <View style={styles.dot} /> : null}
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
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingTop: 10,
  },
  dot: {
    backgroundColor: color.accent,
    borderColor: color.bg,
    borderRadius: 5,
    borderWidth: 2,
    height: 10,
    position: 'absolute',
    right: -5,
    top: -3,
    width: 10,
  },
  item: { alignItems: 'center', flex: 1, gap: 4, minHeight: 48, justifyContent: 'center' },
  label: { fontFamily: font.medium, fontSize: 11 },
})
