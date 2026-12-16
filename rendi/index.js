// index.js
import './polyfill'
import 'expo-router/entry'

import { registerWidgetTaskHandler } from 'react-native-android-widget'

import { widgetTaskHandler } from './src/features/widgets/widget-task-handler'

// Home screen widgets are drawn by this handler, also while the app is closed.
registerWidgetTaskHandler(widgetTaskHandler)
