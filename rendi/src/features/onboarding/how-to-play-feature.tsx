import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { TourCard, TOUR_CARDS } from '@/features/onboarding/tour'
import { color } from '@/features/shared/ui/theme'

/** The first-open tour again, from Profile: the three cards, then back to where the person was. */
export function HowToPlayFeature() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [index, setIndex] = useState(0)

  function next() {
    if (index < TOUR_CARDS.length - 1) setIndex(index + 1)
    else if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <View style={{ backgroundColor: color.bg, flex: 1, paddingBottom: insets.bottom + 16, paddingTop: 12 }}>
      <Animated.View entering={FadeInDown.duration(360)} key={index} style={{ flex: 1 }}>
        <TourCard index={index} last="Back to the world" onNext={next} />
      </Animated.View>
    </View>
  )
}
