import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, CalendarDays, HeartPulse, Pencil, Play, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, ButtonLink } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { cx } from '../../components/cx'
import { ScreenHeader } from '../../components/ScreenHeader'
import { ScreenSkeleton } from '../../components/Skeleton'
import { db } from '../../db/db'
import { MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, Settings, SplitDay } from '../../db/types'
import { useActiveSplit, useActiveWorkout, useExerciseMap, useSettings } from '../../hooks/useAppData'
import { rotationLabel } from '../../lib/calc/rotation'
import { estimateSessionMinutes, plannedFor } from '../../lib/calc/workoutTime'
import { WEEK_ORDER, WEEKDAY_SHORT } from '../../lib/date'
import { countOf } from '../../lib/format'
import { CardioSheet } from '../cardio/CardioSheet'
import { ResumeCard } from '../workout/ResumeCard'
import { useStartWorkout } from '../workout/useStartWorkout'
import { usePlanLine } from './usePlanLine'
import { useRotationPlan } from './useRotationPlan'
import { HistoryList, historyRows, type HistoryRow } from './WorkoutHistory'

function useHistory(limit = 20): HistoryRow[] | undefined {
  return useLiveQuery(async () => {
    const workouts = await db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((w) => w.endedAt !== null)
      .limit(limit)
      .toArray()
    return historyRows(workouts)
  })
}

export default function TrainScreen() {
  const split = useActiveSplit()
  const workout = useActiveWorkout()
  const exercises = useExerciseMap()
  const settings = useSettings()
  const history = useHistory()
  const { start, starting } = useStartWorkout()
  const rotation = useRotationPlan(split)
  const nextPlan = usePlanLine()?.queue[0]?.split
  const [cardio, setCardio] = useState(false)

  if (split === undefined || workout === undefined || !exercises || !settings || !history || rotation === undefined) return <ScreenSkeleton />

  const todayDow = new Date().getDay()
  const busy = starting || workout !== null
  const highlightOf = (d: SplitDay) =>
    rotation ? (rotation.next?.id === d.id ? 'Up next' : null) : split?.split.schedule[todayDow] === d.id ? 'Today' : null
  const handledOf = (d: SplitDay) => {
    const state = rotation?.routines.find((r) => r.day.id === d.id)?.state
    return state === 'done' ? 'Done' : state === 'skipped' ? 'Skipped' : null
  }

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="Training"
        title="Train"
        right={
          <ButtonLink to="/train/exercises" variant="surface" size="sm" icon={<BookOpen size={16} aria-hidden="true" />}>
            Library
          </ButtonLink>
        }
      />

      {workout && <ResumeCard workout={workout} />}

      <section aria-labelledby="split-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="split-h" className="h-display text-[26px]">
              Routines
            </h2>
            {split && (
              <p className="truncate text-[14px] font-bold text-muted">{split.split.name}</p>
            )}
            {split && rotation && (
              <p className="num text-[13px] font-semibold text-accent">
                {rotationLabel(split.split) ?? 'In rotation, no limit'}
                {nextPlan && split.split.rotations ? <span className="text-muted"> · then {nextPlan.name}</span> : null}
              </p>
            )}
          </div>
          {split && (
            <ButtonLink to="/train/split" variant="ghost" size="sm" icon={<CalendarDays size={16} aria-hidden="true" />}>
              Edit plan
            </ButtonLink>
          )}
        </div>

        {split ? (
          split.days.map((d) => (
            <DayCard
              key={d.id}
              day={d}
              exercises={exercises}
              settings={settings}
              weekdays={rotation ? [] : WEEK_ORDER.filter((dow) => split.split.schedule[dow] === d.id)}
              highlight={highlightOf(d)}
              handled={handledOf(d)}
              disabled={busy}
              onStart={() => void start(d.id)}
            />
          ))
        ) : (
          <div className="card p-5">
            <p className="text-[15px] text-muted">No routines yet. Build your own by picking exercises, or start from a template.</p>
            <ButtonLink to="/train/split" variant="surface" className="mt-4" block>
              Use a template
            </ButtonLink>
          </div>
        )}

        <ButtonLink to="/train/routine/new" block icon={<Plus size={18} aria-hidden="true" />}>
          Create routine
        </ButtonLink>

        <ButtonLink to="/train/import" variant="surface" block icon={<Sparkles size={18} aria-hidden="true" />}>
          Import routine (design with AI)
        </ButtonLink>

        <Button
          variant="surface"
          block
          disabled={busy}
          icon={<Plus size={18} aria-hidden="true" />}
          onClick={() => void start(null)}
        >
          Start empty workout
        </Button>
        <Button variant="surface" block icon={<HeartPulse size={18} aria-hidden="true" />} onClick={() => setCardio(true)}>
          Log cardio
        </Button>
        <CardioSheet open={cardio} onClose={() => setCardio(false)} />
        {workout && <p className="text-center text-[13px] text-faint">Finish your current workout to start another.</p>}
      </section>

      <section aria-labelledby="history-h" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="history-h" className="h-display text-[26px]">
            History
          </h2>
          {history.length > 0 && (
            <ButtonLink to="/train/history" variant="ghost" size="sm" aria-label="See all workouts">
              See all
            </ButtonLink>
          )}
        </div>
        {history.length === 0 ? (
          <p className="card p-5 text-[14px] text-muted">Finished workouts show up here.</p>
        ) : (
          <HistoryList rows={history} unit={settings.weightUnit} />
        )}
      </section>
    </div>
  )
}

function DayCard({
  day,
  exercises,
  settings,
  weekdays,
  highlight,
  handled,
  disabled,
  onStart,
}: {
  day: SplitDay
  exercises: Map<string, Exercise>
  settings: Settings
  weekdays: number[]
  /** "Today" (weekday plan) or "Up next" (rotation), or `null`. */
  highlight: string | null
  /** "Done" or "Skipped" in this rotation, or `null`. */
  handled: string | null
  disabled: boolean
  onStart: () => void
}) {
  const list = day.exercises.flatMap((e) => {
    const ex = exercises.get(e.exerciseId)
    return ex ? [{ ...e, ex }] : []
  })
  const muscles = [...new Set(list.map((e) => MUSCLE_LABEL[e.ex.muscle]))]
  const minutes = estimateSessionMinutes(
    list.map((e) => plannedFor(e, e.ex)),
    { compoundSec: settings.restCompoundSec, accessorySec: settings.restAccessorySec },
  )
  return (
    <article className={cx('card flex items-center gap-4 p-4', highlight && 'border-accent')} aria-label={`${day.name} day`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="h-display max-w-full truncate text-[26px]">{day.name}</h3>
          {highlight && (
            <Chip tone="solid" className="h-6 shrink-0 px-2 text-[10px]">
              {highlight}
            </Chip>
          )}
          {handled && !highlight && (
            <Chip className="h-6 shrink-0 px-2 text-[10px]">
              <span className="sr-only">This rotation: </span>
              {handled}
            </Chip>
          )}
        </div>
        <p className="truncate text-[13px] font-bold text-muted">{muscles.join(' · ') || 'No exercises yet'}</p>
        <p className="num text-[13px] font-semibold text-faint">
          {countOf(list.length, 'exercise')}{minutes ? ` · ~${minutes} min` : ''}
          {weekdays.length ? ` · ${weekdays.map((d) => WEEKDAY_SHORT[d]).join(', ')}` : ''}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Link
          to={`/train/routine/${day.id}`}
          aria-label={`Edit ${day.name}`}
          className="flex h-11 w-11 items-center justify-center rounded-btn-sm text-muted active:bg-surface-2"
        >
          <Pencil size={18} aria-hidden="true" />
        </Link>
        <Button
          size="sm"
          variant={highlight ? 'accent' : 'surface'}
          disabled={disabled}
          onClick={onStart}
          icon={<Play size={14} fill="currentColor" aria-hidden="true" />}
        >
          Start
        </Button>
      </div>
    </article>
  )
}
