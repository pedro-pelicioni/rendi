/**
 * What wallets ask a dapp's web address for: its icon, and the Digital Asset Links file that ties the
 * address to the Android app, so the wallet can show the app as verified instead of "unknown".
 */
import { readFileSync } from 'node:fs'

export const ANDROID_PACKAGE = 'app.rendi.mobile'

let icon
/** The app icon, read once. */
export function appIcon() {
  icon ??= readFileSync(new URL('../public/icon.png', import.meta.url))
  return icon
}

/** Pure: SHA-256 fingerprints as Android writes them (AA:BB:...), from a comma-separated setting. */
export function parseFingerprints(value) {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter((item) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(item))
}

/** Pure: the body of /.well-known/assetlinks.json. Empty until the release key's fingerprint is set. */
export function assetLinks(fingerprints, packageName = ANDROID_PACKAGE) {
  if (fingerprints.length === 0) return []
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: fingerprints },
    },
  ]
}
