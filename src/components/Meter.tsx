import type { CSSProperties } from 'react'
import { cx } from './cx'

/**
 * The coloured part of a bar, 0 to 1; its track needs `overflow-hidden` and rounded ends. It slides in from the left
 * (transform only, so nothing is laid out again) and flows to new values.
 */
export function BarFill({ part, className }: { part: number; className?: string }) {
  const p = Number.isFinite(part) ? Math.min(1, Math.max(0, part)) : 0
  return <div className={cx('bar-fill h-full rounded-full', className)} style={{ '--fill': `${p * 100}%` } as CSSProperties} />
}

/** A thin bar filling toward a goal. Decorative: say the numbers next to it. */
export function Meter({ value, goal, className = 'bg-accent' }: { value: number; goal: number; className?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
      <BarFill part={goal > 0 ? value / goal : 0} className={className} />
    </div>
  )
}
