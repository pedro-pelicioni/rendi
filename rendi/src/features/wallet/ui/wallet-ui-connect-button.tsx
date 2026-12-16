import { useToast } from 'heroui-native/toast'

import { PrimaryButton } from '@/features/shared/ui/kit'
import { formatError, isWalletCanceled } from '@/features/wallet/util/format-error'

const WALLET_CONNECT_TOAST_ID = 'wallet-connect-error'

export function WalletUiConnectButton({
  connect,
  label = 'Connect wallet',
}: {
  connect: () => Promise<unknown>
  label?: string
}) {
  const { toast } = useToast()

  async function handleConnect() {
    try {
      toast.hide(WALLET_CONNECT_TOAST_ID)
      await connect()
    } catch (error) {
      const isCanceled = isWalletCanceled(error)

      toast.show({
        actionLabel: 'Try again',
        description: formatError(error),
        duration: 'persistent',
        id: WALLET_CONNECT_TOAST_ID,
        label: isCanceled ? 'Not connected' : 'Could not connect wallet',
        onActionPress: ({ hide }) => {
          hide(WALLET_CONNECT_TOAST_ID)
          void handleConnect()
        },
        placement: 'bottom',
        variant: isCanceled ? 'warning' : 'danger',
      })
    }
  }

  return <PrimaryButton label={label} onPress={() => void handleConnect()} />
}
