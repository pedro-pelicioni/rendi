function codeOf(error: unknown) {
  return error !== null && typeof error === 'object' && 'code' in error ? String(error.code) : ''
}

function messageOf(error: unknown) {
  if (error instanceof Error) return error.message
  if (error !== null && typeof error === 'object' && 'message' in error) return String(error.message)
  return typeof error === 'string' ? error : ''
}

/** True when the person closed the wallet (or its picker) without answering. */
export function isWalletCanceled(error: unknown) {
  const code = codeOf(error)
  const message = messageOf(error)
  return (
    code === 'ERROR_ASSOCIATION_CANCELLED' ||
    code === 'Session not established: Local association cancelled by user' ||
    message.includes('CancellationException') ||
    message.includes('Local association cancelled by user')
  )
}

/**
 * Pure: plain wording for the failures a wallet request really has. Wallets and the wallet protocol
 * report these as codes or as Java exception text, which says nothing to the person holding the phone.
 * Returns null for anything that is not one of them.
 */
export function describeWalletError(error: unknown): string | null {
  const code = codeOf(error)
  const message = messageOf(error)

  if (isWalletCanceled(error)) return 'You closed the wallet before answering. Nothing was signed.'
  if (code === 'ERROR_WALLET_NOT_FOUND' || message.includes('Found no installed wallet')) {
    return 'No Solana wallet was found on this phone. Install one, or set up the Seed Vault Wallet on a Seeker, then try again.'
  }
  if (message.includes('Timed out waiting for response') || message.includes('TimeoutException')) {
    return 'The wallet did not answer within 90 seconds, so the request expired. Nothing was signed. Try again and approve it in the wallet.'
  }
  if (code === 'ERROR_SESSION_TIMEOUT' || code === 'ERROR_SESSION_CLOSED') {
    return 'The connection to the wallet closed before it answered. Nothing was signed. Try again.'
  }
  // -1 authorization failed, -3 not signed: the person said no inside the wallet.
  if (
    code === '-1' ||
    code === '-3' ||
    /authorization (request )?(failed|declined)|declined|not signed/i.test(message)
  ) {
    return 'The request was declined in the wallet. Nothing was signed.'
  }
  // -4: signed, but the wallet could not send it.
  if (code === '-4') return 'The wallet signed the transaction but could not send it to the network. Try again.'
  return null
}

export function formatError(error: unknown) {
  const wallet = describeWalletError(error)
  if (wallet) return wallet

  const message = messageOf(error)
  return message.trim().length > 0 ? message : 'Unknown error occurred'
}
