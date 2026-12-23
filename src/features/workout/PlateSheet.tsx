import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button } from '../../components/Button'
import { cx } from '../../components/cx'
import { updateSettings } from '../../db/actions'
import type { Exercise, Settings, WeightUnit } from '../../db/types'
import { setRemainingWeight } from '../../db/workouts'
import { loadModeLabel, loadRuleOf } from '../../lib/calc/load'
import { loadPlates, PLATE_OPTIONS, plateBarKg, type Loading } from '../../lib/calc/plates'
import { formatWeightValue } from '../../lib/format'
import { round, weightFromKg, weightToKg } from '../../lib/units'

interface PlateSheetProps {
  open: boolean
  onClose: () => void
  workoutId: string
  exercise: Exercise
  unit: WeightUnit
  plates: Settings['plates']
  /** The weight being worked with now, as typed (kg). */
  typedKg: number | null
  /** Are there working sets left to change? */
  canApply: boolean
}

/** Which plates go on each side, for this bar and the plates the gym has. */
export function PlateSheet(props: PlateSheetProps) {
  return (
    <BottomSheet open={props.open} onClose={props.onClose} title="Plates">
      <PlateForm {...props} />
    </BottomSheet>
  )
}

function PlateForm({ onClose, workoutId, exercise, unit, plates, typedKg, canApply }: PlateSheetProps) {
  const [text, setText] = useState(typedKg === null ? '' : formatWeightValue(typedKg, unit))
  const rule = loadRuleOf(exercise)
  const barKg = plateBarKg(exercise, rule) ?? 0
  // The usual bar is stored in kg; gyms with pound plates have 45, 35 or 20 lb bars.
  const bar = rule.mode === 'total' && unit === 'lb' ? Math.round(weightFromKg(barKg, unit) / 5) * 5 : round(weightFromKg(barKg, unit), 2)
  const available = plates[unit]

  // Between what's typed for this exercise and the weight on one side.
  const toSide = (typed: number) => (rule.mode === 'side' ? typed : rule.mode === 'plates' ? typed / 2 : (typed - bar) / 2)
  const toTyped = (side: number) => round(rule.mode === 'side' ? side : rule.mode === 'plates' ? side * 2 : side * 2 + bar, 2)

  const side = toSide(Number(text) || 0)
  const { below, above } = loadPlates(Math.max(0, side), available)
  const exact = below.perSide === above.perSide
  const typedNow = typedKg === null ? null : round(weightFromKg(typedKg, unit), 2)
  const machine = exercise.equipment === 'machine'

  const togglePlate = (p: number) => {
    const next = available.includes(p) ? available.filter((x) => x !== p) : [...available, p].sort((a, b) => b - a)
    if (next.length) void updateSettings({ plates: { ...plates, [unit]: next } })
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <label className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[15px] font-bold">{exercise.name}</span>
          <span className="block text-[13px] text-muted">{loadModeLabel(rule.mode, exercise)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <input
            aria-label={`Weight to load (${loadModeLabel(rule.mode, exercise)})`}
            className="input num w-24 text-center"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const raw = e.target.value.replace(',', '.')
              if (/^\d{0,3}(\.\d{0,2})?$/.test(raw)) setText(raw)
            }}
          />
          <span className="text-[14px] font-semibold text-muted">{unit}</span>
        </span>
      </label>

      {side < 0 && text !== '' ? (
        <p className="text-[14px] font-semibold text-flame">
          That’s less than the {bar} {unit} bar on its own.
        </p>
      ) : (
        <div aria-live="polite" className="flex flex-col gap-3">
          {exact ? (
            <Side loading={below} bar={bar} unit={unit} machine={machine} />
          ) : (
            <>
              <p className="text-[14px] font-semibold text-flame">Your gym’s plates can’t make this exactly. The closest:</p>
              {[below, above].map((l) => (
                <div key={l.perSide} className="flex flex-col gap-2">
                  <Side loading={l} bar={bar} unit={unit} machine={machine} />
                  <Button variant="surface" size="sm" className="self-start" onClick={() => setText(String(toTyped(l.perSide)))}>
                    Choose {toTyped(l.perSide)} {unit}
                  </Button>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {exact && side >= 0 && text !== '' && canApply && toTyped(below.perSide) !== typedNow && (
        <Button
          block
          onClick={async () => {
            await setRemainingWeight(workoutId, exercise.id, weightToKg(toTyped(below.perSide), unit))
            onClose()
          }}
        >
          Use {toTyped(below.perSide)} {unit} for the sets left
        </Button>
      )}

      <div role="group" aria-label="Plates your gym has" className="flex flex-col gap-2 border-t border-divider pt-4">
        <p className="text-[14px] font-bold">Plates your gym has</p>
        <div className="flex flex-wrap gap-2">
          {PLATE_OPTIONS[unit].map((p) => {
            const on = available.includes(p)
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                aria-label={`${p} ${unit} plates`}
                disabled={on && available.length === 1}
                onClick={() => togglePlate(p)}
                className={cx(
                  'num h-11 min-w-[52px] rounded-full border px-3 text-[14px] font-bold',
                  on ? 'border-accent bg-accent text-on-accent' : 'border-border bg-surface-2 text-muted',
                )}
              >
                {p}
              </button>
            )
          })}
        </div>
        <p className="text-[13px] text-muted">Used for every exercise, and for how much weight the app suggests adding.</p>
      </div>
    </div>
  )
}

/** One side of the bar, drawn, with the plates in words. */
function Side({ loading, bar, unit, machine }: { loading: Loading; bar: number; unit: WeightUnit; machine: boolean }) {
  const heaviest = PLATE_OPTIONS[unit][0]!
  const counts = [...new Set(loading.plates)].map((p) => ({ p, n: loading.plates.filter((x) => x === p).length }))
  return (
    <div className="rounded-btn border border-border bg-surface-2 p-3">
      <div aria-hidden="true" className="flex h-[76px] items-center overflow-hidden">
        <span className="h-2.5 w-8 shrink-0 bg-faint" />
        <span className="h-6 w-2 shrink-0 rounded-sm bg-faint" />
        {loading.plates.map((p, i) => (
          <span
            key={i}
            className="num ml-0.5 flex w-7 shrink-0 items-center justify-center rounded-[4px] bg-accent text-[10px] font-extrabold text-on-accent"
            style={{ height: 24 + 48 * Math.sqrt(p / heaviest) }}
          >
            {p}
          </span>
        ))}
        <span className="h-2.5 min-w-[16px] flex-1 rounded-r-full bg-faint" />
      </div>
      <p className="num mt-2 text-[16px] font-bold">
        {counts.length ? `Each side: ${counts.map(({ p, n }) => (n > 1 ? `${n} × ${p}` : p)).join(' + ')}` : machine ? 'No plates' : 'Just the bar'}
      </p>
      <p className="num text-[13px] font-semibold text-muted">
        {round(loading.perSide * 2 + bar, 2)} {unit} total{bar > 0 ? ` with the ${bar} ${unit} ${machine ? 'machine' : 'bar'}` : ''}
      </p>
    </div>
  )
}
