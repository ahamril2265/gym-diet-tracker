import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Trash, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { Button, IconButton } from '../../components/Button'
import { HeroCard } from '../../components/HeroCard'
import { db } from '../../db/db'
import { MUSCLE_LABEL } from '../../db/seed/exercises'
import type { LengthUnit, WeightUnit } from '../../db/types'
import { deleteWorkout, previousSession } from '../../db/workouts'
import { withTotals } from '../../lib/calc/load'
import { summarizeSession } from '../../lib/calc/session'
import { compareSessions, sessionDetail } from '../../lib/calc/sessionDetail'
import { volume } from '../../lib/calc/strength'
import { fromISODate } from '../../lib/date'
import { formatDuration, formatSet, formatShortDate, formatVolume, formatWeightValue } from '../../lib/format'
import { NewAchievements } from '../achievements/NewAchievements'
import { PlanNotice } from '../train/PlanNotice'
import { SessionExercises } from './SessionExercises'
import type { WorkoutData } from './useWorkoutData'

const fullDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const clock = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/** Finish summary (right after finishing) and the read-only view of past workouts. */
export function WorkoutSummary({ data, unit, lengthUnit, justFinished }: { data: WorkoutData; unit: WeightUnit; lengthUnit: LengthUnit; justFinished: boolean }) {
  const navigate = useNavigate()
  const { workout, sets, exercises, bests } = data
  const summary = useMemo(() => summarizeSession(workout, withTotals(sets, exercises), bests), [workout, sets, exercises, bests])
  const detail = useMemo(() => sessionDetail(workout, sets, exercises), [workout, sets, exercises])
  const prSets = useMemo(() => new Set(summary.prs.map((p) => p.setId)), [summary])
  const before = useLiveQuery(async () => {
    const p = await previousSession(workout)
    if (!p) return null
    const all = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    return { volumeKg: volume(withTotals(p.sets, all)), durationMs: p.workout.endedAt! - p.workout.startedAt, day: formatShortDate(fromISODate(p.workout.date)) }
  }, [workout])

  return (
    <div className="flex min-h-dvh flex-col gap-4 px-4 pb-10 pt-[calc(var(--safe-area-inset-top,env(safe-area-inset-top))+12px)]">
      <header className="-mx-2 flex items-center gap-1">
        <IconButton label="Back" variant="ghost" onClick={() => (justFinished ? navigate('/', { replace: true }) : navigate(-1))}>
          <ChevronLeft size={24} aria-hidden="true" />
        </IconButton>
        <p className="eyebrow">{justFinished ? 'Workout complete' : 'Past workout'}</p>
      </header>

      <HeroCard labelledBy="summary-h">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.12em]">{justFinished ? 'Session saved' : 'Session'}</p>
        <h1 id="summary-h" className="h-display mt-1 text-[44px]">
          {workout.name}
        </h1>
        <p className="num mt-1 text-[14px] font-bold">
          {fullDate(workout.startedAt)}
          {workout.endedAt !== null && (
            <span className="block">
              {clock(workout.startedAt)} – {clock(workout.endedAt)}
            </span>
          )}
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Duration" value={formatDuration(summary.durationMs)} />
          <Stat label="Volume" value={formatVolume(summary.volumeKg, unit)} />
          <Stat label="Records" value={String(summary.prs.length)} />
          <Stat label="Exercises" value={String(workout.exerciseOrder.length)} />
          <Stat label="Sets" value={String(detail.sets)} />
          <Stat label="Reps" value={detail.reps.toLocaleString('en-IN')} />
        </dl>
        {before && (
          <p className="mt-3 text-[14px] font-bold">
            Compared with {before.day}: {compareSessions(summary, before)}
          </p>
        )}
      </HeroCard>

      <PlanNotice workoutId={workout.id} />

      {justFinished && <NewAchievements />}

      {workout.notes.trim() && <p className="card whitespace-pre-wrap p-4 text-[15px] italic">{workout.notes.trim()}</p>}

      {detail.muscles.length > 0 && (
        <section aria-labelledby="muscles-h" className="card p-4">
          <h2 id="muscles-h" className="h-display text-[24px]">
            Sets per muscle
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {detail.muscles.map(([m, n]) => (
              <li key={m} className="num rounded-full border border-border bg-surface-2 px-3 py-1 text-[14px] font-bold">
                {MUSCLE_LABEL[m]} <span className="text-accent">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.prs.length > 0 && (
        <section aria-labelledby="prs-h" className="card p-4">
          <h2 id="prs-h" className="h-display flex items-center gap-2 text-[24px]">
            <Trophy size={20} className="text-flame" aria-hidden="true" /> Personal records
          </h2>
          <p className="text-[13px] text-muted">Total weight lifted, bar and both dumbbells included.</p>
          <ul className="mt-2 divide-y divide-divider">
            {summary.prs.map((pr) => (
              <li key={pr.setId} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold">{exercises.get(pr.exerciseId)?.name ?? 'Exercise'}</p>
                  <p className="num text-[13px] font-semibold text-muted">
                    {pr.kinds.includes('e1rm') ? 'Best estimated 1RM' : 'Heaviest for these reps'} · e1RM{' '}
                    {formatWeightValue(Math.round(pr.e1rm * 10) / 10, unit)} {unit}
                  </p>
                </div>
                <span className="num shrink-0 text-[16px] font-extrabold text-flame">{formatSet(pr.kg, pr.reps, unit)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SessionExercises data={data} detail={detail} prSets={prSets} unit={unit} lengthUnit={lengthUnit} />

      <div className="flex flex-col gap-3">
        {justFinished && (
          <Button block onClick={() => navigate('/', { replace: true })}>
            Done
          </Button>
        )}
        <Button
          variant="danger"
          block
          icon={<Trash size={18} aria-hidden="true" />}
          onClick={async () => {
            if (!window.confirm('Delete this workout from your history?')) return
            await deleteWorkout(workout.id)
            navigate('/train', { replace: true })
          }}
        >
          Delete workout
        </Button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-btn bg-on-accent/10 px-2.5 py-2">
      <dt className="text-[11px] font-extrabold uppercase tracking-[0.08em]">{label}</dt>
      <dd className="h-display num mt-0.5 truncate text-[22px] leading-none">{value}</dd>
    </div>
  )
}
