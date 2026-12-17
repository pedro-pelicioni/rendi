import type { WidgetTaskHandlerProps } from 'react-native-android-widget'

import { updateWidgets } from '@/features/widgets/update-widgets'
import { openChestFromWidget, readWidgetData } from '@/features/widgets/widget-data'
import { OPEN_CHEST, renderWidget } from '@/features/widgets/widgets'

/**
 * Android asks for a fresh picture when a widget is added, resized, or its 30-minute timer fires. A tap on a
 * ready chest opens it right there, with the app closed: the XP is saved and every widget redraws. Other taps
 * are links that Android opens by itself.
 */
export async function widgetTaskHandler({
  clickAction,
  renderWidget: render,
  widgetAction,
  widgetInfo,
}: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return
  if (widgetAction === 'WIDGET_CLICK') {
    if (clickAction !== OPEN_CHEST) return
    openChestFromWidget()
    render(renderWidget(widgetInfo.widgetName, readWidgetData(), widgetInfo.width, widgetInfo.height))
    await updateWidgets()
    return
  }
  render(renderWidget(widgetInfo.widgetName, readWidgetData(), widgetInfo.width, widgetInfo.height))
}
