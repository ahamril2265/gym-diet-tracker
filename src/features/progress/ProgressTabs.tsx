import { Link } from 'react-router'
import { cx } from '../../components/cx'
import { GlidePill } from '../../components/GlidePill'
import { PROGRESS_TABS, type ProgressView } from './tabs'

export type { ProgressView } from './tabs'

/** Strength | Cardio | Body | Nutrition segmented control (navigation links, so each view has its own URL). */
export function ProgressTabs({ current }: { current: ProgressView }) {
  return (
    <nav aria-label="Progress sections" className="vt-tabs-box rounded-btn border border-border bg-surface p-1">
      <div className="relative">
        <GlidePill index={PROGRESS_TABS.findIndex((t) => t.view === current)} count={PROGRESS_TABS.length} className="vt-tabs-pill" />
        <div className="vt-tabs-labels relative flex">
          {PROGRESS_TABS.map((t) => (
            <Link
              key={t.view}
              to={t.to}
              replace
              aria-current={t.view === current ? 'page' : undefined}
              className={cx(
                'flex h-11 min-w-0 flex-1 items-center justify-center rounded-[10px] text-[14px] font-bold transition-colors',
                t.view === current ? 'text-on-accent' : 'text-muted',
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}
