import { StatusBar } from 'expo-status-bar'

export function ShellUiThemeStatusBar() {
  // The app is always dark, so the status bar icons are always light.
  return <StatusBar animated style="light" />
}
