import { Check, Play, Undo2 } from 'lucide-react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { skipRoutine, unskipRoutine } from '../../db/plan'
import { MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, Split, SplitDay } from '../../db/types'
import { rotationLabel, type RotationPlan } from '../../lib/calc/rotation'
import { countOf } from '../../lib/format'

/** The routines of this rotation: do any of the ones left now, or skip it. The plan's own order stays. */
export function RotationSheet({
  open,
  onClose,
  split,
  rotation,
  exercises,
  starting,
  onStart,
}: {
  open: boolean
  onClose: () => void
  split: Split
  rotation: RotationPlan
  exercises: Map<string, Exercise>
  starting: boolean
  onStart: (dayId: string) => void
}) {
  const left = rotation.routines.filter((r) => r.state === 'left')
  const handled = rotation.routines.filter((r) => r.state !== 'left')

  const skip = (day: SplitDay) => {
    if (left.length === 1 && !window.confirm(`${day.name} is the last one left. Skip it and complete this rotation?`)) return
    void skipRoutine(day.id)
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Change routine">
      <div className="flex flex-col gap-5 p-4 pb-[calc(var(--safe-area-inset-bottom,env(safe-area-inset-bottom))+20px)]">
        <p className="text-[14px] text-muted">
          Do any routine now. The ones you pass over come up next, unless you skip them. Next rotation follows your usual order again.
        </p>

        <section aria-labelledby="left-h">
          <div className="flex items-center justify-between gap-3">
            <h3 id="left-h" className="eyebrow">
              Still to do
            </h3>
            <p className="num text-[13px] font-bold text-muted" role="status">
              {[rotationLabel(split), `${left.length} of ${rotation.routines.length} left`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <ul className="mt-1 flex flex-col divide-y divide-divider">
            {left.map(({ day }) => {
              const up = day.id === rotation.next?.id
              return (
                <li key={day.id} className="flex min-h-[68px] items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate text-[17px] font-extrabold">{day.name}</span>
                      {up && (
                        <Chip tone="accent" className="h-6 shrink-0 px-2 text-[10px]">
                          Up next
                        </Chip>
                      )}
                    </p>
                    <p className="num truncate text-[13px] font-semibold text-muted">{summary(day, exercises)}</p>
                  </div>
                  <Button size="sm" variant="ghost" className="px-3" aria-label={`Skip ${day.name} this time`} onClick={() => skip(day)}>
                    Skip
                  </Button>
                  <Button
                    size="sm"
                    variant={up ? 'accent' : 'surface'}
                    disabled={starting}
                    aria-label={`Start ${day.name} now`}
                    icon={<Play size={14} fill="currentColor" aria-hidden="true" />}
                    onClick={() => onStart(day.id)}
                  >
                    Start
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>

        {handled.length > 0 && (
          <section aria-labelledby="handled-h">
            <h3 id="handled-h" className="eyebrow">
              This rotation so far
            </h3>
            <ul className="mt-1 flex flex-col divide-y divide-divider">
              {handled.map(({ day, state }) => (
                <li key={day.id} className="flex min-h-[52px] items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-muted">{day.name}</span>
                  {state === 'done' ? (
                    <span className="flex items-center gap-1 pr-2 text-[14px] font-bold text-accent">
                      <Check size={16} strokeWidth={3} aria-hidden="true" /> Done
                    </span>
                  ) : (
                    <>
                      <span className="text-[14px] font-bold text-faint">Skipped</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="px-3"
                        aria-label={`Put ${day.name} back`}
                        icon={<Undo2 size={16} aria-hidden="true" />}
                        onClick={() => void unskipRoutine(day.id)}
                      >
                        Undo
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </BottomSheet>
  )
}

function summary(day: SplitDay, exercises: Map<string, Exercise>): string {
  const known = day.exercises.flatMap((e) => exercises.get(e.exerciseId) ?? [])
  if (!known.length) return 'No exercises yet'
  return [countOf(known.length, 'exercise'), [...new Set(known.map((e) => MUSCLE_LABEL[e.muscle]))].join(', ')].join(' · ')
}
