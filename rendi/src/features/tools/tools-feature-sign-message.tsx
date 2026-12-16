import { useMutation } from '@tanstack/react-query'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'

import { ToolsUiActionCard } from '@/features/tools/ui/tools-ui-action-card'
import { executeWalletSignMessage } from '@/features/wallet/util/execute-wallet-sign-message'

export function ToolsFeatureSignMessage({
  signMessages,
}: {
  signMessages: ReturnType<typeof useMobileWallet>['signMessages']
}) {
  const { isPending, mutateAsync } = useMutation({
    mutationFn: (text: string) => executeWalletSignMessage({ text, signMessages }),
  })

  return (
    <ToolsUiActionCard
      actionLabel="Sign message"
      defaultText="Hello Solana!"
      description="Sign any text with the connected wallet. Free: nothing is sent to the network."
      isLoading={isPending}
      onSubmit={async (text) => {
        const signedPayload = await mutateAsync(text)

        return {
          description: `Signed payload: ${signedPayload}`,
          status: 'success',
          title: 'Message signed',
        }
      }}
      title="Sign a message"
    />
  )
}
