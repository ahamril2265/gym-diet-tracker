import { ChevronRight, Minus, Pencil, Plus } from 'lucide-react'
import { ButtonLink, IconButton } from '../../../components/Button'
import { Chip } from '../../../components/Chip'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { updateSettings } from '../../../db/actions'
import { useActiveSplit, useSettings } from '../../../hooks/useAppData'
import { rotationLabel } from '../../../lib/calc/rotation'
import { useRotationPlan } from '../../train/useRotationPlan'
import { MePage } from '../MePage'
import { SplitWeek } from '../SplitWeek'

export default function TrainingPage() {
  const settings = useSettings()
  const active = useActiveSplit()
  const rotation = useRotationPlan(active)
  if (!settings || active === undefined || rotation === undefined) return <ScreenSkeleton />

  return (
    <MePage title="Training">
      <section className="card p-5" aria-labelledby="split-h">
        <h2 id="split-h" className="h-display text-[24px]">
          Training split
        </h2>
        {active && rotation ? (
          <>
            <p className="mt-1 text-[14px] font-bold text-muted">{active.split.name} · {rotationLabel(active.split) ?? 'in rotation'}</p>
            <ol className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Rotation order">
              {active.days.map((d, i) => (
                <li key={d.id} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight size={14} className="text-faint" aria-hidden="true" />}
                  <Chip tone={rotation.next?.id === d.id ? 'solid' : undefined} className="h-8 px-3 text-[12px]">
                    {d.name}
                    {rotation.next?.id === d.id && <span className="sr-only"> (up next)</span>}
                  </Chip>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[13px] text-muted">Then back to the start. {rotation.next ? `${rotation.next.name} is up next.` : ''}</p>
          </>
        ) : active ? (
          <>
            <p className="mt-1 text-[14px] font-bold text-muted">{active.split.name}</p>
            <div className="mt-3">
              <SplitWeek
                schedule={active.split.schedule}
                nameOf={(id) => active.days.find((d) => d.id === id)?.name.replace('Full Body ', 'FB ') ?? '?'}
                highlightDay={new Date().getDay()}
              />
            </div>
          </>
        ) : (
          <p className="mt-2 text-[14px] text-muted">No split yet.</p>
        )}
        <ButtonLink to="/train/split" variant="surface" size="sm" className="mt-4" icon={<Pencil size={16} aria-hidden="true" />}>
          {active ? 'Edit plan' : 'Set up plan'}
        </ButtonLink>
      </section>

      <section className="card flex flex-col gap-5 p-5" aria-labelledby="training-h">
        <h2 id="training-h" className="h-display text-[24px]">
          Rest timers
        </h2>
        <RestStepper label="Compound lifts" value={settings.restCompoundSec} onChange={(v) => void updateSettings({ restCompoundSec: v })} />
        <RestStepper label="Accessories" value={settings.restAccessorySec} onChange={(v) => void updateSettings({ restAccessorySec: v })} />
      </section>
    </MePage>
  )
}

function formatRest(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function RestStepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const step = 15
  const min = 15
  const max = 600
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px] font-bold">{label}</span>
      <div className="flex items-center gap-2">
        <IconButton label={`Decrease ${label} rest by ${step} seconds`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          <Minus size={18} aria-hidden="true" />
        </IconButton>
        <output className="h-display num w-16 text-center text-[26px]" aria-live="polite">
          {formatRest(value)}
        </output>
        <IconButton label={`Increase ${label} rest by ${step} seconds`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          <Plus size={18} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  )
}
