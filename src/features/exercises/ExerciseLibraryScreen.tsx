import { ChevronLeft, Plus, Trash } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BottomSheet } from '../../components/BottomSheet'
import { Button, IconButton } from '../../components/Button'
import { addCustomExercise, deleteCustomExercise, updateCustomExercise } from '../../db/exercises'
import { alternativesFor } from '../../db/seed/alternatives'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise } from '../../db/types'
import { useExerciseMap } from '../../hooks/useAppData'
import { ExerciseForm } from './ExerciseForm'
import { ExerciseGuide } from './ExerciseGuide'
import { ExerciseList } from './ExerciseList'

export default function ExerciseLibraryScreen() {
  const navigate = useNavigate()
  const library = useExerciseMap()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Exercise | null>(null)
  const [viewing, setViewing] = useState<Exercise | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  return (
    <div className="-mx-4 flex flex-col">
      <header className="flex items-center gap-2 px-2">
        <IconButton label="Back to Train" variant="ghost" onClick={() => navigate('/train')}>
          <ChevronLeft size={24} aria-hidden="true" />
        </IconButton>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Train</p>
          <h1 className="h-display truncate text-[34px]">Exercises</h1>
        </div>
        <Button size="sm" icon={<Plus size={18} aria-hidden="true" />} onClick={() => setCreating(true)} className="mr-2">
          New
        </Button>
      </header>
      <p className="px-4 pt-2 text-[13px] text-faint">Tap an exercise to see how to do it and its alternatives. Custom exercises can be edited.</p>

      <div className="mt-1 rounded-card bg-surface">
        <ExerciseList
          onSelect={(ex) => {
            setDeleteError(null)
            if (ex.custom) setEditing(ex)
            else setViewing(ex)
          }}
        />
      </div>

      <BottomSheet open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.name ?? ''}>
        {viewing && library && (
          <div className="flex flex-col gap-4 p-4 pb-8">
            <p className="text-[14px] font-bold text-muted">
              {MUSCLE_LABEL[viewing.muscle]} · {EQUIPMENT_LABEL[viewing.equipment]} · {viewing.isCompound ? 'Compound' : 'Isolation'} · Built-in
            </p>
            <ExerciseGuide exercise={viewing} />
            <AlternativesList title="Alternatives" items={alternativesFor(viewing.id, library)} />
            <p className="text-[12px] text-faint">
              Built-in alternatives can’t be changed. To link one of your own exercises, edit it and add {viewing.name} as an alternative.
            </p>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={creating} onClose={() => setCreating(false)} title="New exercise">
        <ExerciseForm
          submitLabel="Create exercise"
          onCancel={() => setCreating(false)}
          onSubmit={async (input) => {
            await addCustomExercise(input)
            setCreating(false)
          }}
        />
      </BottomSheet>

      <BottomSheet open={editing !== null} onClose={() => setEditing(null)} title="Edit exercise">
        {editing && (
          <>
            <ExerciseForm
              initial={editing}
              editingId={editing.id}
              submitLabel="Save"
              onCancel={() => setEditing(null)}
              onSubmit={async (input) => {
                await updateCustomExercise(editing.id, input)
                setEditing(null)
              }}
            />
            {library && <LinkedFrom exercise={editing} library={library} />}
            <div className="border-t border-divider p-4">
              {deleteError && (
                <p role="alert" className="mb-3 text-[13px] font-semibold text-danger">
                  {deleteError}
                </p>
              )}
              <Button
                variant="danger"
                block
                icon={<Trash size={18} aria-hidden="true" />}
                onClick={async () => {
                  if (!window.confirm(`Delete "${editing.name}"?`)) return
                  const ok = await deleteCustomExercise(editing.id)
                  if (ok) setEditing(null)
                  else setDeleteError('This exercise has logged sets, so it can’t be deleted (your history needs it).')
                }}
              >
                Delete exercise
              </Button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  )
}

/** Read-only list of alternatives with muscle and equipment. */
function AlternativesList({ title, items }: { title: string; items: Exercise[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="text-[14px] text-muted">None yet.</p>
      ) : (
        <ul className="divide-y divide-divider rounded-btn-sm border border-border">
          {items.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <span className="min-w-0 truncate text-[14px] font-bold">{e.name}</span>
              <span className="shrink-0 text-[12px] font-semibold text-muted">
                {MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** On a custom exercise: other exercises that list it as an alternative (it shows on theirs, and theirs on it). */
function LinkedFrom({ exercise, library }: { exercise: Exercise; library: Map<string, Exercise> }) {
  const own = new Set(exercise.alternatives ?? [])
  const others = alternativesFor(exercise.id, library).filter((e) => !own.has(e.id))
  if (!others.length) return null
  return (
    <div className="px-4 pb-4">
      <AlternativesList title="Also linked from other exercises" items={others} />
    </div>
  )
}
