import { ArrowDown, ArrowUp, ChevronRight, Play, Trash } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button, IconButton } from '../../components/Button'
import { Stepper } from '../../components/Stepper'
import { Switch } from '../../components/Switch'
import { movePlan, removePlan, setCurrentRotation, setPlanRepeat, setRotations, startPlan } from '../../db/plan'
import type { Split } from '../../db/types'
import { countRotations, rotationProgress } from '../../lib/calc/rotation'
import { RotationCount } from './RotationCount'
import type { PlanLineView } from './usePlanLine'

/** Edit plan: how many rotations the current plan goes on for, and which one you're on. */
export function PlanLength({ split }: { split: Split }) {
  const progress = rotationProgress(split)
  const done = split.rotationsDone ?? 0
  return (
    <section className="card flex flex-col gap-4 p-4" aria-labelledby="length-h">
      <h2 id="length-h" className="h-display text-[24px]">
        How long
      </h2>
      <RotationCount value={split.rotations ?? null} done={done} onChange={(n) => void setRotations(split.id, n)} />
      {progress &&
        (progress.finished ? (
          <p className="text-[14px] font-bold text-accent">All {countRotations(progress.total)} done.</p>
        ) : (
          <Stepper
            label="You’re on number"
            hint="Change it if you started earlier"
            value={progress.current}
            min={1}
            max={progress.total}
            onChange={(n) => void setCurrentRotation(split.id, n)}
          />
        ))}
    </section>
  )
}

/** Edit plan: the plans that follow this one, by themselves. */
export function NextPlans({ current, line }: { current: Split; line: PlanLineView }) {
  const { queue, repeat } = line
  if (queue.length === 0 && current.mode !== 'rotation') return null
  return (
    <section className="card flex flex-col gap-2 p-4" aria-labelledby="next-h">
      <h2 id="next-h" className="h-display text-[24px]">
        After this plan
      </h2>
      {queue.length === 0 ? (
        <p className="text-[13px] text-muted">
          Nothing lined up. Pick a plan below, or import one, and choose “Do this after my current plan”.
        </p>
      ) : (
        <>
          {current.mode !== 'rotation' ? (
            <p className="text-[13px] font-semibold text-flame">A weekday plan has no end, so these don’t start by themselves. Switch to Rotation above.</p>
          ) : (
            !current.rotations && (
              <p className="text-[13px] font-semibold text-flame">{current.name} has no limit, so these don’t start by themselves. Set a number of rotations above.</p>
            )
          )}
          <ol className="flex flex-col divide-y divide-divider">
            {queue.map(({ split, routines }, i) => (
              <li key={split.id} className="flex min-h-[60px] items-center gap-1">
                <Link to={`/train/split?plan=${split.id}`} className="flex min-w-0 flex-1 items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{split.name}</span>
                    <span className="num block text-[13px] font-semibold text-muted">
                      {split.rotations ? countRotations(split.rotations) : 'No limit'} · {routines} {routines === 1 ? 'routine' : 'routines'}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                </Link>
                {queue.length > 1 && (
                  <>
                    <IconButton label={`Move ${split.name} earlier`} variant="ghost" disabled={i === 0} onClick={() => void movePlan(split.id, -1)}>
                      <ArrowUp size={18} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`Move ${split.name} later`} variant="ghost" disabled={i === queue.length - 1} onClick={() => void movePlan(split.id, 1)}>
                      <ArrowDown size={18} aria-hidden="true" />
                    </IconButton>
                  </>
                )}
              </li>
            ))}
          </ol>
          <div className="flex items-center justify-between gap-3 border-t border-divider pt-2">
            <span className="min-w-0">
              <span className="block text-[15px] font-bold">Repeat the list</span>
              <span className="block text-[13px] text-muted">
                {repeat ? `After the last one, ${current.name} comes again.` : 'The last one goes on until you choose another.'}
              </span>
            </span>
            <Switch label="Repeat the list" checked={repeat} onChange={(on) => void setPlanRepeat(on)} />
          </div>
        </>
      )}
    </section>
  )
}

/** On a lined-up plan's own page: start it early, or take it out. */
export function LinedUpActions({ split }: { split: Split }) {
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-2">
      <Button
        block
        icon={<Play size={18} aria-hidden="true" />}
        onClick={async () => {
          if (!window.confirm(`Start “${split.name}” now, instead of waiting for your current plan to finish?`)) return
          await startPlan(split.id)
          navigate('/train', { replace: true })
        }}
      >
        Start this plan now
      </Button>
      <Button
        variant="danger"
        block
        icon={<Trash size={18} aria-hidden="true" />}
        onClick={async () => {
          if (!window.confirm(`Remove “${split.name}”?`)) return
          await removePlan(split.id)
          navigate(-1)
        }}
      >
        Remove from the list
      </Button>
    </div>
  )
}
