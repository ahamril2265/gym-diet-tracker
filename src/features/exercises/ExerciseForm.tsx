import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../../components/Button'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Select } from '../../components/Select'
import { db } from '../../db/db'
import type { ExerciseInput } from '../../db/exercises'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Equipment, Muscle } from '../../db/types'
import { useExerciseMap } from '../../hooks/useAppData'
import { ExercisePickerSheet } from './ExercisePickerSheet'

export interface ExerciseFormProps {
  initial?: ExerciseInput
  /** Id being edited, so its own name doesn't count as a duplicate. */
  editingId?: string
  submitLabel: string
  onSubmit: (input: ExerciseInput) => Promise<void> | void
  onCancel?: () => void
}

export function ExerciseForm({ initial, editingId, submitLabel, onSubmit, onCancel }: ExerciseFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [muscle, setMuscle] = useState<Muscle>(initial?.muscle ?? 'chest')
  const [equipment, setEquipment] = useState<Equipment>(initial?.equipment ?? 'dumbbell')
  const [isCompound, setIsCompound] = useState(initial?.isCompound ?? false)
  const [alternatives, setAlternatives] = useState<string[]>(initial?.alternatives ?? [])
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const library = useExerciseMap()

  // Same-muscle exercises go first in the alternatives picker.
  const sameMuscle = useMemo(
    () => (library ? [...library.values()].filter((e) => e.muscle === muscle && e.id !== editingId).sort((a, b) => a.name.localeCompare(b.name)) : []),
    [library, muscle, editingId],
  )

  async function submit() {
    const trimmed = name.trim()
    if (!trimmed) return setError('Enter a name')
    if (trimmed.length > 40) return setError('Keep it under 40 characters')
    const clash = await db.exercises.filter((e) => e.id !== editingId && e.name.toLowerCase() === trimmed.toLowerCase()).first()
    if (clash) return setError('An exercise with this name already exists')
    setBusy(true)
    try {
      await onSubmit({ name: trimmed, muscle, equipment, isCompound, alternatives })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form
        className="flex flex-col gap-4 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Field label="Name" error={error}>
          {(p) => (
            <input
              {...p}
              className="input"
              maxLength={40}
              value={name}
              autoFocus
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Muscle">
            {(p) => (
              <Select {...p} value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>
                {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
                  <option key={m} value={m}>
                    {MUSCLE_LABEL[m]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Equipment">
            {(p) => (
              <Select {...p} value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
                {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((q) => (
                  <option key={q} value={q}>
                    {EQUIPMENT_LABEL[q]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Segmented
          legend="Type (sets the default rest timer)"
          options={[
            { value: 'compound', label: 'Compound' },
            { value: 'isolation', label: 'Isolation' },
          ]}
          value={isCompound ? 'compound' : 'isolation'}
          onChange={(v) => setIsCompound(v === 'compound')}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-[13px] font-bold text-muted">Alternatives (optional)</legend>
          {alternatives.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Chosen alternatives">
              {alternatives.map((id) => {
                const altName = library?.get(id)?.name ?? 'Unknown exercise'
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-label={`Remove ${altName} from alternatives`}
                      onClick={() => setAlternatives((a) => a.filter((x) => x !== id))}
                      className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-2 pl-3 pr-2 text-[13px] font-bold active:bg-border"
                    >
                      {altName}
                      <X size={14} className="text-faint" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <Button variant="surface" size="sm" className="self-start" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setPicking(true)}>
            Add alternative
          </Button>
          <p className="text-[12px] text-faint">Offered first when you swap this exercise, and it’s offered when you swap these.</p>
        </fieldset>
        <div className="flex gap-3 pt-1">
          {onCancel && (
            <Button variant="surface" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" block disabled={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
      {/* Outside the form, so Enter in its search box can't submit the exercise. */}
      <ExercisePickerSheet
          open={picking}
          multiple
          title="Add alternatives"
          suggested={sameMuscle}
          suggestedTitle={`Same muscle · ${MUSCLE_LABEL[muscle]}`}
          hiddenIds={editingId ? new Set([editingId]) : undefined}
          disabledIds={new Set(alternatives)}
          allowCreate={false}
          onClose={() => setPicking(false)}
          onPickMany={(ids) => {
            setAlternatives((a) => [...a, ...ids.filter((id) => !a.includes(id))])
            setPicking(false)
          }}
        />
    </>
  )
}
