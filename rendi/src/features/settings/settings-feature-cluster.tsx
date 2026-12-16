import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AppClusterSwitcher } from '@/features/core/ui/app-cluster-switcher'
import { Field, GhostButton, Panel, Txt } from '@/features/shared/ui/kit'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

export function SettingsFeatureCluster() {
  const { cluster, clusters, resetClusters, updateClusterUrl } = useAppCluster()
  const [selectedClusterId, setSelectedClusterId] = useState<SolanaClusterId>(cluster.id)
  const selectedCluster = clusters.find((item) => item.id === selectedClusterId) ?? clusters[0]
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const url = selectedCluster ? (draftUrls[selectedCluster.id] ?? selectedCluster.url) : ''

  return (
    <ShellUiPage>
      <Panel>
        <View style={{ gap: 4 }}>
          <Txt variant="heading">Network</Txt>
          <Txt tone="muted" variant="small">
            Prices, the daily buy and your progress are on Mainnet. The others are for testing wallet actions.
          </Txt>
        </View>
        <AppClusterSwitcher
          onSelectCluster={(clusterId) => {
            setSelectedClusterId(clusterId)
            setStatus(null)
          }}
          selectedClusterId={selectedClusterId}
        />
      </Panel>
      {selectedCluster ? (
        <Panel>
          <View style={{ gap: 4 }}>
            <Txt variant="heading">{`${selectedCluster.label} address`}</Txt>
            <Txt tone="muted" variant="small">
              The RPC server the app reads from. Leave it empty to turn this network off.
            </Txt>
          </View>
          <Field
            keyboardType="url"
            onChangeText={(value) => {
              setDraftUrls((current) => ({ ...current, [selectedCluster.id]: value }))
            }}
            placeholder="https://"
            value={url}
          />
          {status ? (
            <Txt tone="soft" variant="small">
              {status}
            </Txt>
          ) : null}
          <GhostButton
            label="Save address"
            onPress={() => {
              try {
                updateClusterUrl(selectedCluster.id, url)
                setDraftUrls((current) => {
                  const next = { ...current }
                  delete next[selectedCluster.id]
                  return next
                })
                setStatus(`${selectedCluster.label} address saved.`)
              } catch (error) {
                setStatus(error instanceof Error ? error.message : 'The address could not be saved.')
              }
            }}
          />
          <GhostButton
            label="Reset all to default"
            onPress={() => {
              resetClusters()
              setDraftUrls({})
              setStatus('Every network is back to its default address.')
            }}
          />
        </Panel>
      ) : null}
    </ShellUiPage>
  )
}
