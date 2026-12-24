import { Replace } from 'lucide-react'
import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import type { SplitTemplate } from '../../db/seed/splitTemplates'
import { applyTemplate, createBlankSplit, lineUpTemplate } from '../../db/splits'
import type { PlanMode } from '../../db/types'
import type { ActiveSplit } from '../../hooks/useAppData'
import { AfterCurrentPlan, RotationCount } from './RotationCount'

/** What to do with a template (or `'blank'`, an empty plan): how it's planned, for how long, and now or next. */
export function PlanSheet({ choice, active, onClose }: { choice: SplitTemplate | 'blank' | null; active: ActiveSplit | null; onClose: () => void }) {
  return (
    <BottomSheet open={choice !== null} onClose={onClose} title={choice === 'blank' ? 'Blank plan' : (choice?.name ?? '')}>
      {choice && <PlanForm template={choice === 'blank' ? null : choice} active={active} onDone={onClose} />}
    </BottomSheet>
  )
}

function PlanForm({ template, active, onDone }: { template: SplitTemplate | null; active: ActiveSplit | null; onDone: () => void }) {
  const [mode, setMode] = useState<PlanMode>(active?.split.mode ?? 'week')
  const [rotations, setRotations] = useState<number | null>(template?.rotations ?? null)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    await action()
    onDone()
    window.scrollTo({ top: 0 })
  }
  const useNow = () => {
    const options = { mode, rotations: mode === 'rotation' ? rotations : null }
    return template ? applyTemplate(template, options) : createBlankSplit(options)
  }

  return (
    <div className="flex flex-col gap-5 p-4 pb-[calc(var(--safe-area-inset-bottom,env(safe-area-inset-bottom))+20px)]">
      <Segmented
        legend="Plan by"
        options={[
          { value: 'week', label: 'Weekdays' },
          { value: 'rotation', label: 'Rotation' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'rotation' && <RotationCount value={rotations} onChange={setRotations} />}
      <div className="flex flex-col gap-3">
        <Button block disabled={busy} icon={<Replace size={18} aria-hidden="true" />} onClick={() => void run(useNow)}>
          {active ? 'Replace my plan' : 'Use this plan'}
        </Button>
        {active && mode === 'rotation' && (
          <AfterCurrentPlan active={active} disabled={busy} onLineUp={(first) => void run(() => lineUpTemplate(template, rotations, first))} />
        )}
        {active && <p className="text-[13px] text-muted">Replacing removes “{active.split.name}”. Your workout history is kept.</p>}
      </div>
    </div>
  )
}
