import { Footprints, HeartPulse } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { cx } from '../../components/cx'
import { Meter } from '../../components/Meter'
import type { Settings } from '../../db/types'
import { cardioWeek } from '../../lib/calc/cardio'
import { weekStart } from '../../lib/calc/progress'
import { toISODate } from '../../lib/date'
import { CardioSheet } from './CardioSheet'
import { useCardio, useSteps } from './useCardio'

const tile = 'flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface p-3 text-left transition-[background-color,transform] duration-200 ease-liquid active:scale-[0.97] active:bg-surface-2'

/** Today: this week's cardio (tap to log some) and, with Health Connect linked, today's steps. */
export function ActivityTiles({ settings }: { settings: Settings }) {
  const sessions = useCardio()
  const steps = useSteps(settings.watchLinked) ?? null
  const [logging, setLogging] = useState(false)
  const minutes = sessions ? cardioWeek(sessions, weekStart(toISODate())).counted : 0
  const goal = settings.cardioGoalMin

  return (
    <div className={cx('grid gap-3', steps !== null && 'grid-cols-2')}>
      <button type="button" className={tile} aria-label={`Cardio this week: ${minutes} of ${goal} minutes. Log cardio`} onClick={() => setLogging(true)}>
        <span className="flex w-full items-center gap-2 text-[12px] font-bold text-muted">
          <HeartPulse size={20} className="shrink-0 text-flame" aria-hidden="true" />
          Cardio this week
          {steps === null && <span className="ml-auto text-accent">Log cardio</span>}
        </span>
        <span className="h-display num text-[22px] leading-none">
          {minutes}
          <span className="font-sans text-[12px] font-bold normal-case text-muted"> / {goal} min</span>
        </span>
        <span className="w-full">
          <Meter value={minutes} goal={goal} className="bg-flame" />
        </span>
      </button>

      {steps !== null && (
        <Link to="/progress/cardio" className={tile} aria-label={`${steps} of ${settings.stepGoal} steps today`}>
          <span className="flex items-center gap-2 text-[12px] font-bold text-muted">
            <Footprints size={20} className="shrink-0 text-accent" aria-hidden="true" />
            Steps today
          </span>
          <span className="h-display num whitespace-nowrap text-[22px] leading-none">
            {steps.toLocaleString('en-IN')}
            <span className="font-sans text-[12px] font-bold normal-case text-muted"> / {settings.stepGoal.toLocaleString('en-IN')}</span>
          </span>
          <Meter value={steps} goal={settings.stepGoal} />
        </Link>
      )}

      <CardioSheet open={logging} onClose={() => setLogging(false)} />
    </div>
  )
}
