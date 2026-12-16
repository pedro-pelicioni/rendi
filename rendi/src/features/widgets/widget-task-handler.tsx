import type { WidgetTaskHandlerProps } from 'react-native-android-widget'

import { readWidgetData } from '@/features/widgets/widget-data'
import { renderWidget } from '@/features/widgets/widgets'

/** Android asks for a fresh picture when a widget is added, resized, or its 30-minute timer fires. */
export async function widgetTaskHandler({ renderWidget: render, widgetAction, widgetInfo }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return
  render(renderWidget(widgetInfo.widgetName, readWidgetData(), widgetInfo.width, widgetInfo.height))
}
