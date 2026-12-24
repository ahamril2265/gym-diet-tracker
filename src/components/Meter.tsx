import { cx } from './cx'

/** A thin bar filling toward a goal. Decorative: say the numbers next to it. */
export function Meter({ value, goal, className = 'bg-accent' }: { value: number; goal: number; className?: string }) {
  const part = goal > 0 ? Math.min(1, value / goal) : 0
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
      <div className={cx('h-full rounded-full', className)} style={{ width: `${part * 100}%` }} />
    </div>
  )
}
