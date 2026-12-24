import { ListChecks, Repeat2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, ButtonLink } from '../../components/Button'
import { dismissPlanChange, setRotations, undoPlanChange } from '../../db/plan'
import { useActiveSplit } from '../../hooks/useAppData'
import { countRotations, rotationProgress } from '../../lib/calc/rotation'
import { usePlanLine } from './usePlanLine'

/**
 * Says that the next plan has taken over (with a way back), or that a plan is done and nothing follows it.
 * With `workoutId`, only if that workout was the one that ended the plan.
 */
export function PlanNotice({ workoutId }: { workoutId?: string }) {
  const active = useActiveSplit()
  const line = usePlanLine()
  if (!active || !line) return null
  const { change } = line

  if (change) {
    if (workoutId !== undefined && change.workoutId !== workoutId) return null
    const ended = rotationProgress(change.from)?.finished
    return (
      <Notice eyebrow="New plan" title={change.to.name} icon={<Repeat2 size={24} className="shrink-0 text-accent" aria-hidden="true" />}>
        <p className="text-[14px] text-muted">
          {ended ? `${countRotations(change.from.rotations!)} of ${change.from.name} done. ` : `${change.from.name} is put away. `}
          {change.to.name} starts with your next workout.
        </p>
        <div className="flex flex-wrap gap-2">
          {workoutId === undefined && (
            <Button size="sm" onClick={() => void dismissPlanChange()}>
              OK
            </Button>
          )}
          <Button size="sm" variant="surface" onClick={() => void undoPlanChange()}>
            {ended ? 'Do one more rotation first' : `Go back to ${change.from.name}`}
          </Button>
        </div>
      </Notice>
    )
  }

  const { split } = active
  const progress = rotationProgress(split)
  if (!progress?.finished || line.queue.length > 0) return null
  if (workoutId !== undefined && split.lastCounted !== workoutId) return null
  return (
    <Notice eyebrow="Plan finished" title={`${countRotations(progress.total)} done`} icon={<ListChecks size={24} className="shrink-0 text-accent" aria-hidden="true" />}>
      <p className="text-[14px] text-muted">Choose what comes after {split.name}. Until then it simply goes on.</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink size="sm" to="/train/split#other-plans">
          Choose next plan
        </ButtonLink>
        <Button size="sm" variant="surface" onClick={() => void setRotations(split.id, (split.rotationsDone ?? 0) + 1)}>
          One more rotation
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void setRotations(split.id, null)}>
          No limit
        </Button>
      </div>
    </Notice>
  )
}

function Notice({ eyebrow, title, icon, children }: { eyebrow: string; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-accent/40 bg-accent/10 p-4" aria-label={eyebrow}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="h-display text-[26px]">{title}</h2>
        </div>
        {icon}
      </div>
      {children}
    </section>
  )
}
