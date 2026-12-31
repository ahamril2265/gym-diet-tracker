import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { db } from '../../db/db'
import type { WeightUnit, Workout, WorkoutSet } from '../../db/types'
import { withTotals } from '../../lib/calc/load'
import { volume } from '../../lib/calc/strength'
import { fromISODate } from '../../lib/date'
import { countOf, formatDuration, formatShortDate, formatVolume } from '../../lib/format'

export interface HistoryRow {
  workout: Workout
  volumeKg: number
  sets: number
}

/** Volume and set counts for these workouts; only their sets are read. */
export async function historyRows(workouts: Workout[]): Promise<HistoryRow[]> {
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
  const rows = new Map(workouts.map((workout) => [workout.id, { workout, own: [] as WorkoutSet[] }]))
  for (const s of withTotals(await db.sets.where('workoutId').anyOf([...rows.keys()]).toArray(), exercises)) rows.get(s.workoutId)?.own.push(s)
  return [...rows.values()].map(({ workout, own }) => ({ workout, volumeKg: volume(own), sets: own.filter((s) => s.done && !s.isWarmup).length }))
}

export function HistoryList({ rows, unit }: { rows: HistoryRow[]; unit: WeightUnit }) {
  return (
    <ul className="card divide-y divide-divider overflow-hidden">
      {rows.map((h) => (
        <li key={h.workout.id}>
          <Link to={`/workout/${h.workout.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 active:bg-surface-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-extrabold">{h.workout.name}</p>
              <p className="num text-[13px] font-semibold text-muted">
                {formatShortDate(fromISODate(h.workout.date))} · {formatDuration((h.workout.endedAt ?? 0) - h.workout.startedAt)} · {formatVolume(h.volumeKg, unit)} ·{' '}
                {countOf(h.sets, 'set')}
              </p>
            </div>
            <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
