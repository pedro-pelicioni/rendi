import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { Pressable, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { Tag, Txt } from '@/features/shared/ui/kit'
import { color, radius } from '@/features/shared/ui/theme'

export function AppClusterSwitcher({
  onSelectCluster,
  selectedClusterId,
}: {
  onSelectCluster?: (clusterId: SolanaClusterId) => void
  selectedClusterId?: SolanaClusterId
}) {
  const { cluster: activeCluster, clusters, setCluster } = useAppCluster()
  const selectedId = selectedClusterId ?? activeCluster.id

  return (
    <View style={{ gap: 8 }}>
      {clusters.map((cluster) => {
        const isActive = activeCluster.id === cluster.id
        const isSelected = selectedId === cluster.id

        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: isActive }}
            key={cluster.id}
            onPress={() => {
              onSelectCluster?.(cluster.id)
              if (cluster.isEnabled) setCluster(cluster.id)
            }}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: isSelected ? color.accentWash : color.bg,
              borderColor: isSelected ? color.accent : color.line,
              borderRadius: radius.control,
              borderWidth: 1,
              flexDirection: 'row',
              gap: 12,
              opacity: pressed ? 0.7 : 1,
              paddingHorizontal: 14,
              paddingVertical: 12,
            })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="heading">{cluster.label}</Txt>
              <Txt numberOfLines={1} tone="muted" variant="small">
                {cluster.url || 'No address set'}
              </Txt>
            </View>
            {isActive ? <Tag label="In use" tone="up" /> : cluster.isEnabled ? null : <Tag label="Off" tone="warn" />}
          </Pressable>
        )
      })}
    </View>
  )
}
