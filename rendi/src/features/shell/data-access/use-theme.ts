import * as SystemUI from 'expo-system-ui'
import { Uniwind } from 'uniwind'

import { color, font } from '@/features/shared/ui/theme'

// Rendi has one look. Pinning the theme here keeps every `dark:` class and the component library on it,
// whatever the phone's own setting is.
Uniwind.setTheme('dark')
SystemUI.setBackgroundColorAsync(color.bg).catch(() => undefined)

export interface UseThemeResult {
  backgroundColor: string
  foregroundColor: string
  iconColor: { default: string; selected: string }
  indicatorColor: string
  isDark: true
  isLight: false
  mutedColor: string
  navigationHeaderOptions: {
    headerShadowVisible: false
    headerStyle: { backgroundColor: string }
    headerTitleAlign: 'left'
    headerTintColor: string
    headerTitleStyle: { color: string; fontFamily: string; fontSize: number }
  }
  theme: 'dark'
  tintColor: string
}

const THEME: UseThemeResult = {
  backgroundColor: color.bg,
  foregroundColor: color.text,
  iconColor: { default: color.muted, selected: color.accent },
  indicatorColor: color.accentWash,
  isDark: true,
  isLight: false,
  mutedColor: color.muted,
  navigationHeaderOptions: {
    headerShadowVisible: false,
    headerStyle: { backgroundColor: color.bg },
    headerTitleAlign: 'left',
    headerTintColor: color.text,
    headerTitleStyle: { color: color.text, fontFamily: font.medium, fontSize: 18 },
  },
  theme: 'dark',
  tintColor: color.accent,
}

export function useTheme(): UseThemeResult {
  return THEME
}
