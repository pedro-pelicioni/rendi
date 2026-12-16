import type { PropsWithChildren } from 'react'

import { Screen } from '@/features/shared/ui/kit'

/** A scrolling page under a navigation header. */
export function ShellUiPage({ children }: PropsWithChildren) {
  return <Screen keyboardShouldPersistTaps="handled">{children}</Screen>
}
