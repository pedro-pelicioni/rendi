import Ionicons from '@expo/vector-icons/Ionicons'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import type { Account } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { Fragment } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { Divider, Figure, Notice, Panel, Screen, SectionTitle, Tag, type Tone, Txt } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { useGetTransactionSignatures } from '@/features/wallet/data-access/use-get-transaction-signatures'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

type WalletActivityGroup = {
  dateKey: string
  title: string
  transactions: WalletActivityTransaction[]
}

type WalletActivityTransaction = NonNullable<ReturnType<typeof useGetTransactionSignatures>['data']>[number]

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})

function formatDate(blockTime: WalletActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'Unknown date'
  }

  return dateFormatter.format(new Date(Number(blockTime) * 1000))
}

function formatTime(blockTime: WalletActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'Time unavailable'
  }

  return timeFormatter.format(new Date(Number(blockTime) * 1000))
}

function getDateKey(blockTime: WalletActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'unknown'
  }

  return new Date(Number(blockTime) * 1000).toISOString().slice(0, 10)
}

function groupTransactionsByDate(transactions: readonly WalletActivityTransaction[]) {
  return transactions.reduce<WalletActivityGroup[]>((groups, transaction) => {
    const dateKey = getDateKey(transaction.blockTime)
    const lastGroup = groups[groups.length - 1]

    if (lastGroup?.dateKey === dateKey) {
      lastGroup.transactions.push(transaction)
      return groups
    }

    groups.push({
      dateKey,
      title: formatDate(transaction.blockTime),
      transactions: [transaction],
    })
    return groups
  }, [])
}

function getTransactionStatus(transaction: WalletActivityTransaction): { label: string; tone: Tone } {
  if (transaction.err) return { label: 'Failed', tone: 'down' }
  if (transaction.confirmationStatus === 'finalized') return { label: 'Final', tone: 'up' }
  return { label: transaction.confirmationStatus === 'confirmed' ? 'Confirmed' : 'Pending', tone: 'muted' }
}

export function WalletFeatureActivity() {
  const { account, connect } = useMobileWallet()

  if (!account) {
    return (
      <Screen>
        <Txt tone="soft">Connect a wallet to see what it has signed lately.</Txt>
        <WalletUiConnectButton connect={connect} />
      </Screen>
    )
  }
  return <WalletFeatureActivityList account={account} />
}

function WalletFeatureActivityList({ account }: { account: Account }) {
  const { cluster } = useAppCluster()
  const activity = useGetTransactionSignatures(account.address)
  const transactions = activity.data
  const groups = groupTransactionsByDate(transactions ?? [])
  // A failed refetch keeps the last list, so say so rather than passing it off as current.
  const isStale = transactions !== undefined && activity.isError

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[color.accent]}
          onRefresh={() => void activity.refetch()}
          progressBackgroundColor={color.surfaceHigh}
          refreshing={activity.isRefetching}
          tintColor={color.accent}
        />
      }
    >
      <Txt tone="muted" variant="small">
        {`The last transactions this wallet signed on ${cluster.label}. Pull down to refresh.`}
      </Txt>

      {activity.isLoading ? (
        <Txt tone="muted">Loading activity…</Txt>
      ) : transactions === undefined ? (
        // Without this branch a failed read falls through to the empty state and claims there is
        // no activity, which is indistinguishable from a genuinely empty history.
        <Notice text={formatError(activity.error)} title="Activity could not be loaded" />
      ) : groups.length ? (
        <>
          {isStale ? (
            <Notice
              text={`Showing the last list that loaded. ${formatError(activity.error)}`}
              title="Refresh failed"
              tone="warn"
            />
          ) : null}
          {groups.map((group) => (
            <Panel key={group.dateKey}>
              <SectionTitle>{group.title}</SectionTitle>
              {group.transactions.map((transaction, index) => {
                const explorerUrl = getExplorerUrl({
                  network: { id: cluster.id, url: cluster.url },
                  path: `/tx/${transaction.signature}`,
                  provider: 'solana',
                })
                const status = getTransactionStatus(transaction)

                return (
                  <Fragment key={transaction.signature}>
                    {index > 0 ? <Divider /> : null}
                    <Pressable
                      accessibilityHint="Opens this transaction in Solana Explorer."
                      accessibilityLabel={`Transaction ${ellipsify(transaction.signature)}, ${status.label}`}
                      accessibilityRole="link"
                      onPress={() => void Linking.openURL(explorerUrl)}
                      style={({ pressed }) => ({ gap: 6, opacity: pressed ? 0.7 : 1 })}
                    >
                      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                        <Figure size="md" style={{ flex: 1 }}>
                          {ellipsify(transaction.signature, 6)}
                        </Figure>
                        <Tag label={status.label} tone={status.tone} />
                        <Ionicons color={color.dim} name="open-outline" size={16} />
                      </View>
                      <Txt tone="muted" variant="small">
                        {formatTime(transaction.blockTime)}
                      </Txt>
                    </Pressable>
                  </Fragment>
                )
              })}
            </Panel>
          ))}
        </>
      ) : (
        <Panel>
          <Txt variant="heading">Nothing signed yet</Txt>
          <Txt tone="muted" variant="small">
            Your first daily buy will show up here, with a link to see it on Solana Explorer.
          </Txt>
        </Panel>
      )}
    </Screen>
  )
}
