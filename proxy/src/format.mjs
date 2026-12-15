/** Plain-language number formatting shared by the briefing and the token check. */
export function usd(value) {
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 0 : 2
  return `$${abs.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
}

export function signedUsd(value) {
  return `${value < 0 ? '-' : '+'}${usd(value)}`
}

export function signedPct(value) {
  return `${value < 0 ? '-' : '+'}${Math.abs(value).toFixed(Math.abs(value) >= 10 ? 0 : 1)}%`
}

export function compactUsd(value) {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `$${(abs / 1e9).toFixed(1)}B`
  if (abs >= 1e6) return `$${(abs / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `$${(abs / 1e3).toFixed(0)}K`
  return `$${abs.toFixed(0)}`
}
