import { Minus, Pencil, Plus } from 'lucide-react'
import { ButtonLink, IconButton } from '../../../components/Button'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { updateSettings } from '../../../db/actions'
import { useActiveSplit, useSettings } from '../../../hooks/useAppData'
import { MePage } from '../MePage'
import { SplitWeek } from '../SplitWeek'

export default function TrainingPage() {
  const settings = useSettings()
  const active = useActiveSplit()
  if (!settings || active === undefined) return <ScreenSkeleton />

  return (
    <MePage title="Training">
      <section className="card p-5" aria-labelledby="split-h">
        <h2 id="split-h" className="h-display text-[24px]">
          Training split
        </h2>
        {active ? (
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
          {active ? 'Edit split' : 'Set up split'}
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
