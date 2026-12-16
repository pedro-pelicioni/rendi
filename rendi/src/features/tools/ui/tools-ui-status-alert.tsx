import { Notice } from '@/features/shared/ui/kit'
import type { ToolsActionStatus } from '@/features/tools/ui/tools-ui-action-card'

export function ToolsUiStatusAlert({ description, status, title }: ToolsActionStatus) {
  return <Notice text={description} title={title} tone={status === 'success' ? 'up' : 'down'} />
}
