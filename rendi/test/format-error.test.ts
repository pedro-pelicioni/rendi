import assert from 'node:assert/strict'
import { test } from 'node:test'

import { describeWalletError, formatError, isWalletCanceled } from '../src/features/wallet/util/format-error'

test('wallet errors: a request the wallet never answered is explained, not shown as Java text', () => {
  const error = new Error('java.util.concurrent.TimeoutException: Timed out waiting for response with id=1')
  assert.match(formatError(error), /did not answer within 90 seconds/)
  assert.doesNotMatch(formatError(error), /java/)
})

test('wallet errors: closing the wallet and declining inside it are told apart', () => {
  const closed = Object.assign(new Error('closed'), { code: 'ERROR_ASSOCIATION_CANCELLED' })
  assert.equal(isWalletCanceled(closed), true)
  assert.match(formatError(closed), /closed the wallet/)

  const declined = Object.assign(new Error('sign request declined'), { code: -3 })
  assert.equal(isWalletCanceled(declined), false)
  assert.match(formatError(declined), /declined in the wallet/)
  assert.match(formatError(Object.assign(new Error('authorization request failed'), { code: -1 })), /declined/)
})

test('wallet errors: a phone with no wallet gets a next step', () => {
  const error = Object.assign(new Error('Found no installed wallet that supports the mobile wallet protocol.'), {
    code: 'ERROR_WALLET_NOT_FOUND',
  })
  assert.match(formatError(error), /No Solana wallet was found/)
})

test('wallet errors: everything else keeps its own message', () => {
  assert.equal(describeWalletError(new Error('Market data is rate limited. Try again shortly.')), null)
  assert.equal(
    formatError(new Error('Market data is rate limited. Try again shortly.')),
    'Market data is rate limited. Try again shortly.',
  )
  assert.equal(formatError({ message: 'plain object' }), 'plain object')
  assert.equal(formatError(undefined), 'Unknown error occurred')
  assert.equal(formatError('  '), 'Unknown error occurred')
})
