import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import { Stepper } from '../../components/Stepper'
import type { ActiveSplit } from '../../hooks/useAppData'
import { MAX_ROTATIONS, USUAL_ROTATIONS } from '../../lib/calc/rotation'

/** How many rotations a plan goes on for: no limit, or a number. */
export function RotationCount({ value, onChange, done = 0 }: { value: number | null; onChange: (v: number | null) => void; done?: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        legend="How many rotations"
        options={[
          { value: 'none', label: 'No limit' },
          { value: 'set', label: 'Set a number' },
        ]}
        value={value === null ? 'none' : 'set'}
        onChange={(v) => onChange(v === 'none' ? null : Math.max(USUAL_ROTATIONS, done + 1))}
      />
      {value !== null && <Stepper label="Rotations" hint="One is every routine once" value={value} min={Math.min(value, done + 1)} max={MAX_ROTATIONS} onChange={onChange} />}
    </div>
  )
}

/**
 * "Do this after my current plan". A current plan without a limit gets a number of rotations first, or the next
 * one would never start. Only rotation plans have a next one.
 */
export function AfterCurrentPlan({ active, disabled, onLineUp }: { active: ActiveSplit; disabled?: boolean; onLineUp: (currentRotations?: number) => void }) {
  const { split } = active
  const done = split.rotationsDone ?? 0
  const [first, setFirst] = useState(Math.max(USUAL_ROTATIONS, done + 1))

  if (split.mode !== 'rotation') {
    return <p className="text-[13px] text-muted">To do this after your current plan instead, first switch {split.name} to Rotation in Edit plan.</p>
  }
  return (
    <div className="flex flex-col gap-3 rounded-btn border border-border p-3">
      {!split.rotations && (
        <Stepper label={`First: ${split.name}`} hint={`Rotations in total. You’re on number ${done + 1}.`} value={first} min={done + 1} max={MAX_ROTATIONS} onChange={setFirst} />
      )}
      <Button variant="surface" block disabled={disabled} icon={<CalendarPlus size={18} aria-hidden="true" />} onClick={() => onLineUp(split.rotations ? undefined : first)}>
        Do this after my current plan
      </Button>
    </div>
  )
}
