import { Notice } from '@/features/shared/ui/kit'

type WalletUiStatusAlertProps = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function WalletUiStatusAlert({ description, status, title }: WalletUiStatusAlertProps) {
  return <Notice text={description} title={title} tone={status === 'success' ? 'up' : 'down'} />
}
