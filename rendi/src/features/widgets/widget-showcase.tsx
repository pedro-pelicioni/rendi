import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { WidgetPreview } from 'react-native-android-widget'

import { logEvent, useGameEvents } from '@/features/game/data-access/game-store'
import { useInvestor } from '@/features/investor/data-access/investor-store'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { GhostButton, Panel, Txt } from '@/features/shared/ui/kit'
import { pinWidget } from '@/features/widgets/update-widgets'
import { readWidgetData } from '@/features/widgets/widget-data'
import { HoardWidget, OPEN_CHEST, RenWidget, type WidgetName } from '@/features/widgets/widgets'

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

const SMALL = 168
const WIDE_HEIGHT = 176

/**
 * Both home screen widgets, live and tappable inside the app, with a button to put each one on the home
 * screen. A tap on a preview does what it does on the home screen.
 */
export function WidgetShowcase() {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  const [help, setHelp] = useState(false)
  // Each of these redraws the previews when the game, the plan or the class changes.
  useGameEvents()
  useFills()
  usePlan()
  useInvestor()
  if (Platform.OS !== 'android') return null
  const data = readWidgetData(new Date(currentTime()))

  function tap({ clickAction, clickActionData }: { clickAction: string; clickActionData?: Record<string, unknown> }) {
    if (clickAction === OPEN_CHEST) {
      logEvent('chest')
      return
    }
    const uri = typeof clickActionData?.uri === 'string' ? clickActionData.uri : null
    if (!uri?.startsWith('rendi://')) return
    const route = `/${uri.slice('rendi://'.length)}`
    router.navigate(route as Parameters<typeof router.navigate>[0])
  }

  function add(name: WidgetName) {
    void pinWidget(name).then((asked) => setHelp(!asked))
  }

  return (
    <Panel>
      <View style={{ gap: 4 }}>
        <Txt variant="heading">On your home screen</Txt>
        <Txt tone="muted" variant="small">
          Ren shows today’s quest, your streak and the daily chest. Open the chest right from the widget.
        </Txt>
      </View>
      <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))} style={{ gap: 12 }}>
        {width > 0 ? (
          <>
            <WidgetPreview
              height={WIDE_HEIGHT}
              onClick={tap}
              renderWidget={(size) => <HoardWidget data={data} height={size.height} width={size.width} />}
              width={width}
            />
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
              <WidgetPreview
                height={SMALL}
                onClick={tap}
                renderWidget={(size) => <RenWidget data={data} height={size.height} width={size.width} />}
                width={SMALL}
              />
              <View style={{ flex: 1, gap: 10 }}>
                <GhostButton icon="add" label="Add small" onPress={() => add('RenWidget')} />
                <GhostButton icon="add" label="Add wide" onPress={() => add('HoardWidget')} />
              </View>
            </View>
          </>
        ) : null}
      </View>
      {help ? (
        <Txt tone="muted" variant="small">
          Your launcher did not open the prompt. Long-press an empty spot on the home screen, tap Widgets, and find
          Rendi.
        </Txt>
      ) : null}
    </Panel>
  )
}
