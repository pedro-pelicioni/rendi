export function formatUsd(value: number) {
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 0 : 2
  const text = abs.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
  return `${value < 0 ? '-' : ''}$${text}`
}

export function formatSignedUsd(value: number) {
  return `${value < 0 ? '-' : '+'}${formatUsd(Math.abs(value))}`
}

export function formatSignedPct(value: number) {
  const abs = Math.abs(value)
  return `${value < 0 ? '-' : '+'}${abs.toFixed(abs >= 10 ? 0 : abs >= 1 ? 1 : 2)}%`
}

/** Token amounts: enough digits to be honest about small numbers, no trailing noise on big ones. */
export function formatAmount(value: number) {
  const abs = Math.abs(value)
  if (abs === 0) return '0'
  if (abs >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (abs >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 4 })
  return value.toLocaleString('en-US', { maximumSignificantDigits: 4 })
}

export function formatPrice(value: number) {
  if (value >= 1) return formatUsd(value)
  return `$${value.toLocaleString('en-US', { maximumSignificantDigits: 4 })}`
}

export function formatTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}
