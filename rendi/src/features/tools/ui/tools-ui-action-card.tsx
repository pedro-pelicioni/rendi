import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import { Field, GhostButton, Panel, Txt } from '@/features/shared/ui/kit'
import { ToolsUiStatusAlert } from '@/features/tools/ui/tools-ui-status-alert'
import { formatError } from '@/features/wallet/util/format-error'

export type ToolsActionStatus = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function ToolsUiActionCard({
  actionLabel,
  defaultText,
  description,
  isLoading,
  onSubmit,
  renderExtra,
  title,
}: {
  actionLabel: string
  defaultText: string
  description: string
  isLoading: boolean
  onSubmit(text: string): Promise<ToolsActionStatus>
  renderExtra?: (text: string) => ReactNode
  title: string
}) {
  const [status, setStatus] = useState<ToolsActionStatus | null>(null)
  const [text, setText] = useState(defaultText)
  const submitDisabled = !text.trim() || isLoading

  return (
    <Panel>
      <View style={{ gap: 4 }}>
        <Txt variant="heading">{title}</Txt>
        <Txt tone="muted" variant="small">
          {description}
        </Txt>
      </View>
      {renderExtra?.(text)}
      <Field editable={!isLoading} onChangeText={setText} placeholder="Text" value={text} />
      {status ? <ToolsUiStatusAlert {...status} /> : null}
      <GhostButton
        disabled={submitDisabled}
        label={isLoading ? 'Waiting for your wallet…' : actionLabel}
        onPress={async () => {
          const value = text.trim()
          if (!value || isLoading) return

          try {
            setStatus(null)
            setStatus(await onSubmit(value))
          } catch (error) {
            setStatus({ description: formatError(error), status: 'danger', title: `${title} failed` })
          }
        }}
      />
    </Panel>
  )
}
