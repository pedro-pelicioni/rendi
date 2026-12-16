import type { YieldRisk } from '@/features/investor/data-access/investor-profile'
import { Tag, type Tone } from '@/features/shared/ui/kit'

const RISK: Record<YieldRisk, { label: string; tone: Tone }> = {
  high: { label: 'Higher risk', tone: 'down' },
  low: { label: 'Lower risk', tone: 'up' },
  medium: { label: 'Moves with SOL', tone: 'warn' },
}

export function RiskTag({ risk }: { risk: YieldRisk }) {
  const { label, tone } = RISK[risk] ?? RISK.high
  return <Tag label={label} tone={tone} />
}

export const formatApy = (apy: number) => `${apy.toFixed(apy >= 10 ? 0 : 1)}%`
