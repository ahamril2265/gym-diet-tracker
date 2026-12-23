import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button } from '../../components/Button'
import { cx } from '../../components/cx'
import type { Exercise, LoadMode, LoadRule, WeightUnit } from '../../db/types'
import { setLoadRule } from '../../db/workouts'
import { defaultLoadRule, loadModeLabel, loadModesFor, loadRuleOf, sameRule, totalKg } from '../../lib/calc/load'
import { formatWeightValue } from '../../lib/format'
import { weightToKg } from '../../lib/units'

interface LoadSheetProps {
  open: boolean
  onClose: () => void
  workoutId: string
  exercise: Exercise
  unit: WeightUnit
  /** Has this exercise been logged before? Then ask whether past sets were typed the same way. */
  hasPast: boolean
}

/** Chooses what the typed weight means for an exercise, and its bar weight. */
export function LoadSheet(props: LoadSheetProps) {
  return (
    <BottomSheet open={props.open} onClose={props.onClose} title="How is the weight counted?">
      <LoadForm {...props} />
    </BottomSheet>
  )
}

const usesBar = (mode: LoadMode) => mode === 'side' || mode === 'plates'

function LoadForm({ onClose, workoutId, exercise, unit, hasPast }: LoadSheetProps) {
  const current = loadRuleOf(exercise)
  const [mode, setMode] = useState(current.mode)
  const [bar, setBar] = useState(formatWeightValue(current.barKg || defaultLoadRule(exercise).barKg, unit))
  const [saving, setSaving] = useState(false)

  const barKg = weightToKg(Number(bar) || 0, unit)
  const rule: LoadRule = { mode, barKg: usesBar(mode) ? barKg : 0 }
  const changed = !sameRule(rule, current)
  const exampleKg = weightToKg(20, unit)

  const save = async (recountPast: boolean) => {
    setSaving(true)
    try {
      await setLoadRule(exercise.id, rule, recountPast, workoutId)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <p className="text-[14px] text-muted">What do you type for {exercise.name}? Records, volume and badges use the total.</p>
      <div role="radiogroup" aria-label="What you type" className="flex flex-col gap-2">
        {loadModesFor(exercise).map((m) => {
          const total = totalKg(exampleKg, { mode: m, barKg: usesBar(m) ? barKg : 0 })
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cx('min-h-[56px] rounded-btn border px-4 py-2 text-left', mode === m ? 'border-accent bg-accent/10' : 'border-border bg-surface-2')}
            >
              <span className="block text-[15px] font-bold">{loadModeLabel(m, exercise)}</span>
              <span className="num block text-[13px] font-semibold text-muted">
                Type 20 = {formatWeightValue(total, unit)} {unit} total
              </span>
            </button>
          )
        })}
      </div>

      {usesBar(mode) && (
        <label className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-bold">{exercise.equipment === 'machine' ? 'Empty machine or sled' : 'Bar weight'}</span>
          <span className="flex items-center gap-2">
            <input
              className="input num w-24 text-center"
              inputMode="decimal"
              autoComplete="off"
              value={bar}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const raw = e.target.value.replace(',', '.')
                if (/^\d{0,3}(\.\d{0,2})?$/.test(raw)) setBar(raw)
              }}
            />
            <span className="text-[14px] font-semibold text-muted">{unit}</span>
          </span>
        </label>
      )}

      {hasPast ? (
        <div className="flex flex-col gap-2">
          <Button block disabled={!changed || saving} onClick={() => void save(true)}>
            I’ve always typed it this way
          </Button>
          <Button block variant="surface" disabled={!changed || saving} onClick={() => void save(false)}>
            Only from this workout on
          </Button>
          <p className="text-[13px] text-muted">The first one recounts your past sets too. The second leaves them as they are.</p>
        </div>
      ) : (
        <Button block disabled={!changed || saving} onClick={() => void save(true)}>
          Save
        </Button>
      )}
    </div>
  )
}
