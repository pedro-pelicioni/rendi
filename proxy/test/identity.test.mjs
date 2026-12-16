import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ANDROID_PACKAGE, appIcon, assetLinks, parseFingerprints } from '../src/identity.mjs'

const PRINT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':')

test('identity: fingerprints are trimmed, upper-cased and anything else is dropped', () => {
  assert.deepEqual(parseFingerprints(` ${PRINT.toLowerCase()} , not-a-fingerprint,, AA:BB`), [PRINT])
  assert.deepEqual(parseFingerprints(undefined), [])
})

test('identity: asset links name the app and its signing key, and are empty without a key', () => {
  assert.deepEqual(assetLinks([]), [])
  const [statement] = assetLinks([PRINT])
  assert.equal(statement.target.package_name, ANDROID_PACKAGE)
  assert.deepEqual(statement.target.sha256_cert_fingerprints, [PRINT])
  assert.deepEqual(statement.relation, ['delegate_permission/common.handle_all_urls'])
})

test('identity: the icon is a PNG', () => {
  assert.deepEqual([...appIcon().subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47])
})
