/** A deposit Rendi built and the person's wallet signed. Kept on this phone, as a record of what was sent. */
export interface Deposit {
  amount: number
  asset: string
  /** ISO time it was confirmed or sent. */
  at: string
  confirmed: boolean
  poolId: string
  project: string
  signature: string
  strategyId: string
}

/** Pure: how much went into one strategy through Rendi, in whole tokens. */
export function depositedIn(deposits: Deposit[], strategyId: string) {
  return deposits
    .filter((deposit) => deposit.strategyId === strategyId)
    .reduce((sum, deposit) => sum + deposit.amount, 0)
}
