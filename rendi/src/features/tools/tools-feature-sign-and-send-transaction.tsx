import {
  useWalletSignAndSendTransaction,
  type UseWalletSignAndSendTransactionProps,
} from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { ToolsUiActionCard } from '@/features/tools/ui/tools-ui-action-card'

export function ToolsFeatureSignAndSendTransaction(props: UseWalletSignAndSendTransactionProps) {
  const { isPending, mutateAsync } = useWalletSignAndSendTransaction(props)

  return (
    <ToolsUiActionCard
      actionLabel="Sign and send"
      defaultText="Hello Solana!"
      description="Send a transaction that only carries this note. It moves no funds, but the network fee (a fraction of a cent in SOL) is paid by your wallet."
      isLoading={isPending}
      onSubmit={async (text) => {
        const signature = await mutateAsync(text)

        return {
          description: `Signature: ${signature}`,
          status: 'success',
          title: 'Transaction sent',
        }
      }}
      title="Send a note on chain"
    />
  )
}
