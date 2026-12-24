import { ArrowDown, ArrowLeftRight, ArrowUp, Link2, Trash } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { NumberInput } from '../../components/NumberInput'
import { alternativesFor } from '../../db/seed/alternatives'
import { MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, SplitExercise } from '../../db/types'
import { countUnit } from '../../lib/cardio'
import { movePlanned, partnerIndex, removePlanned, togglePair } from '../../lib/calc/superset'
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet'

/** Editable list of planned exercises: sets × rep range, superset with the next, swap, move up/down, remove. */
export function ExercisePlanList({
  items,
  exercises,
  onChange,
  emptyText = 'No exercises yet',
}: {
  items: SplitExercise[]
  /** The whole library (alternatives can be any exercise). */
  exercises: Map<string, Exercise>
  onChange: (items: SplitExercise[]) => void
  emptyText?: string
}) {
  const [swapIndex, setSwapIndex] = useState<number | null>(null)
  const update = (i: number, patch: Partial<SplitExercise>) => onChange(items.map((e, j) => (j === i ? { ...e, ...patch } : e)))
  const swapping = swapIndex !== null ? items[swapIndex] : undefined

  if (items.length === 0) {
    return <p className="rounded-btn border border-dashed border-border p-4 text-center text-[14px] text-muted">{emptyText}</p>
  }

  return (
    <>
      <ol className="flex flex-col divide-y divide-divider">
        {items.map((e, i) => {
          const ex = exercises.get(e.exerciseId)
          const name = ex?.name ?? 'Unknown exercise'
          const partner = partnerIndex(items, i)
          const partnerName = exercises.get(items[partner === -1 ? i + 1 : partner]?.exerciseId ?? '')?.name
          return (
            <li key={`${e.exerciseId}-${i}`} className={cx('flex flex-col gap-2 py-3', partner !== -1 && '-ml-3 border-l-2 !border-l-accent pl-2.5')}>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-bold">
                    <span className="num mr-1.5 text-faint">{i + 1}.</span>
                    {name}
                  </span>
                  <span className="block truncate text-[12px] font-bold text-faint">
                    {ex && MUSCLE_LABEL[ex.muscle]}
                    {partner !== -1 && <span className="text-accent"> · Superset with {partnerName}</span>}
                  </span>
                </span>
                <span className="flex shrink-0 items-center">
                  {(partner !== -1 || i < items.length - 1) && (
                    <IconButton
                      label={partner !== -1 ? `Split the superset of ${name} and ${partnerName}` : `Superset ${name} with ${partnerName}`}
                      aria-pressed={partner !== -1}
                      variant="ghost"
                      className={partner !== -1 ? '!text-accent' : undefined}
                      onClick={() => onChange(togglePair(items, i))}
                    >
                      <Link2 size={18} aria-hidden="true" />
                    </IconButton>
                  )}
                  <IconButton label={`Swap ${name} for an alternative`} variant="ghost" onClick={() => setSwapIndex(i)}>
                    <ArrowLeftRight size={18} aria-hidden="true" />
                  </IconButton>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <NumberInput label={`${name} sets`} value={e.sets} min={1} max={10} onValue={(sets) => update(i, { sets })} className="w-12" />
                <span className="text-[13px] font-bold text-faint" aria-hidden="true">
                  ×
                </span>
                <NumberInput
                  label={`${name} minimum ${countUnit(ex)}`}
                  value={e.repMin}
                  min={1}
                  max={100}
                  onValue={(repMin) => update(i, { repMin, repMax: Math.max(repMin, e.repMax) })}
                  className="w-12"
                />
                <span className="text-[13px] font-bold text-faint" aria-hidden="true">
                  –
                </span>
                <NumberInput
                  label={`${name} maximum ${countUnit(ex)}`}
                  value={e.repMax}
                  min={1}
                  max={100}
                  onValue={(repMax) => update(i, { repMax, repMin: Math.min(repMax, e.repMin) })}
                  className="w-12"
                />
                <div className="ml-auto flex">
                  <IconButton label={`Move ${name} up`} variant="ghost" disabled={i === 0} onClick={() => onChange(movePlanned(items, i, -1))}>
                    <ArrowUp size={18} aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Move ${name} down`} variant="ghost" disabled={i === items.length - 1} onClick={() => onChange(movePlanned(items, i, 1))}>
                    <ArrowDown size={18} aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Remove ${name}`} variant="ghost" onClick={() => onChange(removePlanned(items, i))}>
                    <Trash size={18} aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      <ExercisePickerSheet
        open={swapping !== undefined}
        title={`Swap ${swapping ? (exercises.get(swapping.exerciseId)?.name ?? '') : ''}`}
        disabledIds={new Set(items.map((e) => e.exerciseId))}
        suggested={swapping ? alternativesFor(swapping.exerciseId, exercises) : undefined}
        onClose={() => setSwapIndex(null)}
        onPick={(exerciseId) => {
          // Same row, same sets and reps; only the exercise changes.
          if (swapIndex !== null && !items.some((e) => e.exerciseId === exerciseId)) update(swapIndex, { exerciseId })
          setSwapIndex(null)
        }}
      />
    </>
  )
}
