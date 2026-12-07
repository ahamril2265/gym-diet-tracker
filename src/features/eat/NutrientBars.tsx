import { cx } from '../../components/cx'
import type { FoodLog, Sex } from '../../db/types'
import { formatNutrient, NUTRIENT_INFO, nutrientNumber, nutrientTargets, sumNutrients, type NutrientTracking } from '../../lib/nutrients'

/**
 * The day's tracked nutrients against their targets (fibre: reach it) or limits (sodium: stay under, turns red when
 * over). Entries without a value count as unknown, not zero, and are flagged so a low total isn't misleading.
 */
export function NutrientBars({ logs, tracking, sex }: { logs: FoodLog[]; tracking: NutrientTracking; sex: Sex }) {
  if (tracking.tracked.length === 0) return null
  const { total, missing } = sumNutrients(logs)
  const targets = nutrientTargets(tracking, sex)

  return (
    <div className="mt-4 flex flex-col gap-2.5 border-t border-divider pt-3" aria-label="Nutrients">
      {tracking.tracked.map((key) => {
        const info = NUTRIENT_INFO[key]
        const eaten = total[key]
        const target = targets[key]
        const over = info.goal === 'atMost' && eaten > target
        const pct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0
        const unknown = logs.length > 0 ? missing[key] : 0
        return (
          <div key={key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">
                {info.label}
                <span className="font-semibold normal-case tracking-normal text-faint">{info.goal === 'atMost' ? ' · limit' : ' · target'}</span>
              </span>
              <span className={cx('num text-[13px] font-bold', over ? 'text-flame' : 'text-fg')}>
                {nutrientNumber(key, eaten)}
                <span className="text-faint"> / {formatNutrient(key, target)}</span>
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-label={`${info.label} ${info.goal === 'atMost' ? 'against its limit' : 'eaten'}`}
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuenow={eaten}
            >
              <div className={cx('h-full rounded-full transition-[width] duration-500', over ? 'bg-flame' : 'bg-accent')} style={{ width: `${pct}%` }} />
            </div>
            {unknown > 0 && (
              <p className="mt-0.5 text-[11px] text-faint">
                {unknown === logs.length
                  ? `No entry has a ${info.label.toLowerCase()} value yet`
                  : `${unknown} of ${logs.length} entries ${unknown === 1 ? 'has' : 'have'} no ${info.label.toLowerCase()} value`}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
