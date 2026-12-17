import { Platform } from 'react-native'
import { getWidgetInfo, requestPinWidget, requestWidgetUpdate } from 'react-native-android-widget'

import { readWidgetData } from '@/features/widgets/widget-data'
import { renderWidget, WIDGET_NAMES, type WidgetName } from '@/features/widgets/widgets'

/** Redraws every Rendi widget on the home screen. Does nothing when none is placed. */
export async function updateWidgets() {
  if (Platform.OS !== 'android') return
  const data = readWidgetData()
  await Promise.all(
    WIDGET_NAMES.map((widgetName) =>
      requestWidgetUpdate({
        renderWidget: (info) => renderWidget(widgetName, data, info.width, info.height),
        widgetName,
      }).catch(() => undefined),
    ),
  )
}

/** Whether any Rendi widget is on the home screen. */
export async function hasWidgets() {
  if (Platform.OS !== 'android') return false
  try {
    const placed = await Promise.all(WIDGET_NAMES.map((name) => getWidgetInfo(name)))
    return placed.some((list) => list.length > 0)
  } catch {
    return false
  }
}

/**
 * Opens the launcher's own "Add to home screen" prompt. Resolves to false when the launcher cannot pin
 * widgets; then the user adds it from the widget picker.
 */
export async function pinWidget(widgetName: WidgetName) {
  if (Platform.OS !== 'android') return false
  try {
    return await requestPinWidget({ widgetName })
  } catch {
    return false
  }
}
