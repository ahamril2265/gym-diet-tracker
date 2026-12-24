import { Check, ChevronRight, HeartPulse, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, ButtonLink } from '../../components/Button'
import { Meter } from '../../components/Meter'
import { ScreenHeader } from '../../components/ScreenHeader'
import { ScreenSkeleton } from '../../components/Skeleton'
import { Stepper } from '../../components/Stepper'
import { updateSettings } from '../../db/actions'
import type { CardioLog, ISODate, LengthUnit, Settings } from '../../db/types'
import { useProfile, useSettings } from '../../hooks/useAppData'
import { cardioWeek, type CardioSession } from '../../lib/calc/cardio'
import { weekStart } from '../../lib/calc/progress'
import { CARDIO_GOAL, cardioExtras, cardioKcal, EFFORT_LABEL, formatMinutes, STEP_GOAL } from '../../lib/cardio'
import { fromISODate, toISODate } from '../../lib/date'
import { formatShortDate, formatWeekRange } from '../../lib/format'
import { isNativeApp } from '../../native/platform'
import { ProgressTabs } from '../progress/ProgressTabs'
import { CardioSheet } from './CardioSheet'
import { useCardio, useSteps } from './useCardio'

const WEEKS_SHOWN = 8

/** /progress/cardio: this week against the goal, steps, everything logged by week, and the goals. */
export default function CardioScreen() {
  const settings = useSettings()
  const profile = useProfile()
  const sessions = useCardio()
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader eyebrow="Progress" title="Cardio" />
      <ProgressTabs current="cardio" />
      {settings && profile && sessions ? <Cardio settings={settings} weightKg={profile.weightKg} sessions={sessions} /> : <ScreenSkeleton />}
    </div>
  )
}

function Cardio({ settings, weightKg, sessions }: { settings: Settings; weightKg: number; sessions: CardioSession[] }) {
  const [sheet, setSheet] = useState<{ edit: CardioLog | null } | null>(null)
  const goal = settings.cardioGoalMin
  const week = cardioWeek(sessions, weekStart(toISODate()))
  const left = goal - week.counted

  return (
    <>
      <section className="card flex flex-col gap-3 p-5" aria-labelledby="week-h">
        <h2 id="week-h" className="eyebrow">
          This week
        </h2>
        <p className="h-display num text-[44px] leading-none">
          {week.counted} <span className="text-[24px] text-muted">/ {goal} min</span>
        </p>
        <Meter value={week.counted} goal={goal} className="bg-flame" />
        <p className="text-[13px] text-muted">
          {left > 0 ? `${left} min to go.` : 'Goal reached.'} Hard minutes count double.
          {week.counted !== week.minutes && ` You did ${week.minutes} min in all.`}
        </p>
        <Button block icon={<Plus size={18} aria-hidden="true" />} onClick={() => setSheet({ edit: null })}>
          Log cardio
        </Button>
      </section>

      <StepsCard settings={settings} />

      <Weeks sessions={sessions} goal={goal} weightKg={weightKg} unit={settings.lengthUnit} onEdit={(edit) => setSheet({ edit })} />

      <section className="card flex flex-col gap-4 p-5" aria-labelledby="goals-h">
        <h2 id="goals-h" className="h-display text-[24px]">
          Goals
        </h2>
        <Stepper label="Cardio a week" hint="150 min is the usual health advice" value={goal} {...CARDIO_GOAL} format={(n) => `${n}`} onChange={(cardioGoalMin) => void updateSettings({ cardioGoalMin })} />
        {isNativeApp() && (
          <Stepper label="Steps a day" value={settings.stepGoal} {...STEP_GOAL} format={(n) => n.toLocaleString('en-IN')} onChange={(stepGoal) => void updateSettings({ stepGoal })} />
        )}
      </section>

      <CardioSheet open={sheet !== null} edit={sheet?.edit ?? null} onClose={() => setSheet(null)} />
    </>
  )
}

function StepsCard({ settings }: { settings: Settings }) {
  const steps = useSteps(settings.watchLinked)
  if (!isNativeApp() || steps === undefined) return null
  return (
    <section className="card flex flex-col gap-3 p-5" aria-labelledby="steps-h">
      <h2 id="steps-h" className="eyebrow">
        Steps today
      </h2>
      {steps !== null ? (
        <>
          <p className="h-display num text-[36px] leading-none">
            {steps.toLocaleString('en-IN')} <span className="text-[20px] text-muted">/ {settings.stepGoal.toLocaleString('en-IN')}</span>
          </p>
          <Meter value={steps} goal={settings.stepGoal} />
          <p className="text-[13px] text-muted">From Health Connect. If only your phone counts them, steps taken without it are missing.</p>
        </>
      ) : (
        <>
          <p className="text-[14px] text-muted">Allow steps in Health Connect to see them here and on Today.</p>
          <ButtonLink to="/me/watch" variant="surface" size="sm" className="self-start">
            Health Connect
          </ButtonLink>
        </>
      )}
    </section>
  )
}

function Weeks({ sessions, goal, weightKg, unit, onEdit }: { sessions: CardioSession[]; goal: number; weightKg: number; unit: LengthUnit; onEdit: (log: CardioLog) => void }) {
  const [all, setAll] = useState(false)
  const mondays = [...new Set(sessions.map((s) => weekStart(s.date)))]
  const thisWeek: ISODate = weekStart(toISODate())

  if (!sessions.length) {
    return (
      <p className="card p-5 text-[14px] text-muted">
        <HeartPulse size={18} className="mr-1.5 inline align-[-3px] text-flame" aria-hidden="true" />
        Walks, runs, rides and cardio exercises in your workouts show up here.
      </p>
    )
  }
  return (
    <section aria-labelledby="log-h" className="flex flex-col gap-3">
      <h2 id="log-h" className="h-display text-[26px]">
        Logged
      </h2>
      {(all ? mondays : mondays.slice(0, WEEKS_SHOWN)).map((monday) => {
        const w = cardioWeek(sessions, monday)
        return (
          <div key={monday} className="card overflow-hidden">
            <h3 className="num flex items-center justify-between gap-3 border-b border-divider px-4 py-3 text-[14px] font-extrabold">
              {monday === thisWeek ? 'This week' : formatWeekRange(monday)}
              <span className={w.counted >= goal ? 'text-accent' : 'text-muted'}>
                {w.counted >= goal && <Check size={16} className="mr-1 inline align-[-3px]" role="img" aria-label="Goal reached" />}
                {formatMinutes(w.counted)}
              </span>
            </h3>
            <ul className="divide-y divide-divider">
              {w.sessions.map((s) => (
                <li key={s.id}>
                  <Row session={s} onEdit={onEdit}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{s.label}</span>
                      <span className="num block text-[13px] font-semibold text-muted">
                        {[
                          formatShortDate(fromISODate(s.date)),
                          s.workout ? `in ${s.workout.name}` : s.effort && EFFORT_LABEL[s.effort],
                          cardioExtras(s, unit),
                          `~${cardioKcal(s, weightKg)} kcal`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {s.note && <span className="block text-[13px] italic text-muted">{s.note}</span>}
                    </span>
                    <span className="num shrink-0 text-[15px] font-extrabold">{formatMinutes(s.minutes)}</span>
                    <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                  </Row>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      {!all && mondays.length > WEEKS_SHOWN && (
        <Button variant="surface" block onClick={() => setAll(true)}>
          Show all {mondays.length} weeks
        </Button>
      )}
      <p className="text-[12px] text-faint">Calories are rough estimates. They aren’t added to what you can eat, because your targets already allow for your activity.</p>
    </section>
  )
}

/** Opens the entry to change it, or the workout it was part of. */
function Row({ session, onEdit, children }: { session: CardioSession; onEdit: (log: CardioLog) => void; children: ReactNode }) {
  const className = 'flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2'
  const { log, workout } = session
  if (workout) {
    return (
      <Link to={`/workout/${workout.id}`} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" className={className} onClick={() => log && onEdit(log)}>
      {children}
    </button>
  )
}
