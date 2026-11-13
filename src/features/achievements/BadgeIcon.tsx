import { Lock } from 'lucide-react'
import { cx } from '../../components/cx'
import { iconFor, TIER_TONE } from './meta'

/** Round medal: ring and icon coloured by tier; greyed with a lock while not earned. */
export function BadgeIcon({ family, tier, locked, size = 56 }: { family: string; tier: number; locked?: boolean; size?: number }) {
  const Icon = iconFor(family)
  return (
    <span
      aria-hidden="true"
      className={cx(
        'relative flex shrink-0 items-center justify-center rounded-full border-2',
        locked ? 'border-border bg-surface text-disabled' : TIER_TONE[tier] ?? TIER_TONE[0],
      )}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.46)} strokeWidth={2} />
      {locked && (
        <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border border-border bg-surface-2 text-faint">
          <Lock size={11} />
        </span>
      )}
    </span>
  )
}
