import { Check, Info, Trophy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cx } from '../../components/cx'
import type { Exercise, LengthUnit, WeightUnit } from '../../db/types'
import { loadModeLabel, loadRuleOf } from '../../lib/calc/load'
import { previousAsTyped, type ExerciseDetail, type SessionDetail } from '../../lib/calc/sessionDetail'
import { cardioExtras, countUnit, formatDistance, isTimedCardio } from '../../lib/cardio'
import { fromISODate } from '../../lib/date'
import { formatClock, formatSet, formatShortDate, formatTarget, formatVolume, formatWeightValue } from '../../lib/format'
import { ExerciseGuideSheet } from '../exercises/ExerciseGuide'
import type { WorkoutData } from './useWorkoutData'

/** Every exercise of a finished workout: a table of its sets, then how it compares with the plan and last time. */
export function SessionExercises({ data, detail, prSets, unit, lengthUnit }: { data: WorkoutData; detail: SessionDetail; prSets: Set<string>; unit: WeightUnit; lengthUnit: LengthUnit }) {
  const [guide, setGuide] = useState<Exercise | null>(null)
  const hasRest = detail.groups.flat().some((e) => e.sets.some((s) => s.restMs !== null))

  return (
    <section aria-labelledby="ex-h" className="flex flex-col gap-3">
      <div>
        <h2 id="ex-h" className="h-display text-[26px]">
          Exercises
        </h2>
        {hasRest && <p className="text-[13px] text-faint">Rest is the time since you ticked the set before, so it includes doing the set.</p>}
      </div>
      {detail.groups.length === 0 && <p className="card p-4 text-[14px] text-muted">No sets were logged.</p>}
      {detail.groups.map((group) => (
        <div key={group[0]!.exerciseId} className={cx('card divide-y divide-divider', group.length > 1 && 'border-accent/60')}>
          {group.length > 1 && <p className="px-4 py-2 text-[12px] font-extrabold uppercase tracking-[0.12em] text-accent">Superset</p>}
          {group.map((e) => (
            <ExerciseBlock key={e.exerciseId} e={e} data={data} prSets={prSets} unit={unit} lengthUnit={lengthUnit} onGuide={setGuide} />
          ))}
        </div>
      ))}
      {guide && <ExerciseGuideSheet exercise={guide} open onClose={() => setGuide(null)} />}
    </section>
  )
}

/** The number without its unit, which the table's heading gives. */
const bare = (text: string) => text.replace(/ (reps|s|min)$/, '')

function ExerciseBlock({ e, data, prSets, unit, lengthUnit, onGuide }: { e: ExerciseDetail; data: WorkoutData; prSets: Set<string>; unit: WeightUnit; lengthUnit: LengthUnit; onGuide: (ex: Exercise) => void }) {
  const ex = data.exercises.get(e.exerciseId)
  const own = data.sets.filter((s) => s.exerciseId === e.exerciseId)
  const mode = (own[0]?.load ?? loadRuleOf(ex)).mode
  const counts = countUnit(ex)
  const timed = isTimedCardio(ex)
  const weighted = !timed && e.sets.some((s) => s.kg)
  const showTotal = weighted && e.sets.some((s) => s.totalKg !== null && s.totalKg !== s.kg)
  const showKm = e.sets.some((s) => s.km)
  const showIncline = e.sets.some((s) => s.incline)
  const showRest = e.sets.some((s) => s.restMs !== null)
  const previous = previousAsTyped(data.previous[e.exerciseId] ?? [], own, ex).filter((s) => !s.isWarmup)
  const working = e.sets.filter((s) => s.number !== null).length
  const reached = e.target !== null && e.setsOnTarget >= e.target.sets
  const note = data.workout.exerciseNotes[e.exerciseId]
  const cell = 'py-2 pl-2 text-right font-semibold'

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-[17px] font-extrabold leading-tight">
          {ex ? (
            <button type="button" className="min-h-[32px] text-left active:text-accent" aria-label={`${ex.name}: how to do it`} onClick={() => onGuide(ex)}>
              {ex.name}
              <Info size={16} className="mb-0.5 ml-1.5 inline text-accent" aria-hidden="true" />
            </button>
          ) : (
            'Exercise'
          )}
        </h3>
        {ex && weighted && mode !== 'total' && <p className="text-[12px] font-semibold text-faint">Weights: {loadModeLabel(mode, ex).toLowerCase()}</p>}
      </div>

      <table className="num w-full text-[15px]">
        <thead>
          <tr className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
            <th scope="col" className="pb-1 text-left">Set</th>
            <th scope="col" className="pb-1 pl-2 text-right">{weighted ? `${unit} × ${counts}` : counts}</th>
            {showTotal && <th scope="col" className="pb-1 pl-2 text-right">Total</th>}
            {showKm && <th scope="col" className="pb-1 pl-2 text-right">Distance</th>}
            {showIncline && <th scope="col" className="pb-1 pl-2 text-right">Incline</th>}
            {showRest && <th scope="col" className="pb-1 pl-2 text-right">Rest</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-divider border-t border-divider">
          {e.sets.map((s) => (
            <tr key={s.id} className={s.number === null ? 'text-muted' : undefined}>
              <th scope="row" className="py-2 text-left font-bold">
                {s.number ?? <span className="text-[13px]">Warm-up</span>}
                {prSets.has(s.id) && <Trophy size={15} className="mb-0.5 ml-1.5 inline text-flame" role="img" aria-label="Record" />}
              </th>
              <td className={cx(cell, 'font-extrabold', prSets.has(s.id) && 'text-flame')}>{s.kg || !weighted ? bare(formatSet(timed ? null : s.kg, s.reps, unit, counts)) : `0 × ${s.reps}`}</td>
              {showTotal && <td className={cell}>{s.totalKg === null ? '–' : `${formatWeightValue(s.totalKg, unit)} ${unit}`}</td>}
              {showKm && <td className={cell}>{s.km ? formatDistance(s.km, lengthUnit) : '–'}</td>}
              {showIncline && <td className={cell}>{s.incline ? `${s.incline}%` : '–'}</td>}
              {showRest && <td className={cx(cell, 'text-muted')}>{s.restMs === null ? '–' : formatClock(s.restMs)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="flex flex-col gap-1.5 text-[14px]">
        {e.target && (
          <Line label="Plan">
            {formatTarget(e.target, counts)}
            {reached ? (
              <span className="text-accent">
                {' '}
                <Check size={15} className="mb-0.5 inline" aria-hidden="true" /> reached
              </span>
            ) : (
              <span className="text-muted">
                {' '}
                · {working < e.target.sets ? `${working} of ${e.target.sets} sets done` : `${e.setsOnTarget} of ${e.target.sets} sets reached it`}
              </span>
            )}
          </Line>
        )}
        {previous.length > 0 && (
          <Line label="Last time">
            {timed
              ? previous.map((s) => [formatSet(null, s.reps, unit, counts), cardioExtras(s, lengthUnit)].filter(Boolean).join(' · ')).join(', ')
              : previous.map((s) => bare(formatSet(s.kg, s.reps, unit, counts))).join(' · ')}
            <span className="text-muted"> ({formatShortDate(fromISODate(previous[0]!.date))})</span>
          </Line>
        )}
        {weighted && e.e1rm > 0 && <Line label="Est. 1RM">{`${formatWeightValue(Math.round(e.e1rm * 10) / 10, unit)} ${unit}`}</Line>}
        {weighted && e.volumeKg > 0 && <Line label="Volume">{formatVolume(e.volumeKg, unit)}</Line>}
        {note && (
          <Line label="Note">
            <span className="whitespace-pre-wrap font-semibold italic">{note}</span>
          </Line>
        )}
      </dl>
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-[72px] shrink-0 font-semibold text-muted">{label}</dt>
      <dd className="num min-w-0 flex-1 break-words font-bold">{children}</dd>
    </div>
  )
}
