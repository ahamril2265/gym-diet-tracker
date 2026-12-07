import { ArrowLeftRight, ArrowRight, Check, CopyPlus, NotebookPen, Plus, Trash } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../db/seed/exercises'
import type { Exercise, WeightUnit, WorkoutSet } from '../../db/types'
import { addSet, deleteSet, setExerciseNote, updateSet, type PreviousNote } from '../../db/workouts'
import { fromISODate } from '../../lib/date'
import { detectPRs, matchPrevious, type Bests } from '../../lib/calc/strength'
import { haptic, unlockAudio } from '../../lib/feedback'
import { formatSet, formatShortDate, formatTarget, formatWeightValue } from '../../lib/format'
import { restTimer } from '../../lib/restTimer'
import { weightToKg } from '../../lib/units'
import { SetValueInput } from './SetValueInput'

/** Warm-ups rest at most this long. */
const WARMUP_REST_SEC = 60

export interface ExerciseCardProps {
  workoutId: string
  exercise: Exercise
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  bests: Bests
  target: { sets: number; repMin: number; repMax: number }
  unit: WeightUnit
  restSec: number
  note: string
  /** Last note for this exercise from an earlier workout. */
  previousNote: PreviousNote | null
  /** Called when an unsaved note was saved automatically (leaving the exercise or closing notes). */
  onNoteAutoSaved?: () => void
  onNext?: () => void
  onReplace: () => void
  onRemove: () => void
}

export function ExerciseCard(props: ExerciseCardProps) {
  const { workoutId, exercise, sets, previous, bests, target, unit, restSec, note, previousNote, onNoteAutoSaved, onNext, onReplace, onRemove } = props
  const [optionsFor, setOptionsFor] = useState<WorkoutSet | null>(null)
  // Open when there's a note from today or from last time, so last time's note is seen.
  const [notesOpen, setNotesOpen] = useState(note !== '' || previousNote !== null)
  const [needsReps, setNeedsReps] = useState<string | null>(null)
  const repsRefs = useRef(new Map<string, HTMLInputElement>())

  const prevBySet = useMemo(() => matchPrevious(sets, previous), [sets, previous])
  const prs = useMemo(() => detectPRs(bests, sets), [bests, sets])
  const allDone = sets.length > 0 && sets.every((s) => s.done)

  let working = 0
  const labels = new Map(sets.map((s) => [s.id, s.isWarmup ? 'W' : String(++working)]))

  async function toggle(s: WorkoutSet) {
    unlockAudio()
    if (s.done) {
      await updateSet(s.id, { done: false, completedAt: undefined })
      return
    }
    if (s.reps === null) {
      setNeedsReps(s.id)
      repsRefs.current.get(s.id)?.focus()
      return
    }
    setNeedsReps(null)
    await updateSet(s.id, { done: true, kg: s.kg ?? 0, completedAt: Date.now() })
    haptic()
    restTimer.start(workoutId, s.isWarmup ? Math.min(WARMUP_REST_SEC, restSec) : restSec)
  }

  const nameId = `ex-${exercise.id}`

  return (
    <section aria-labelledby={nameId} className="card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 id={nameId} className="h-display text-[28px]">
            {exercise.name}
          </h2>
          <p className="text-[13px] font-bold text-muted">
            {MUSCLE_LABEL[exercise.muscle]} · {EQUIPMENT_LABEL[exercise.equipment]} ·{' '}
            <span className="num">{formatTarget(target)}</span>
          </p>
        </div>
        <IconButton
          label={`Swap ${exercise.name} for an alternative`}
          variant="ghost"
          onClick={() => {
            if (!sets.some((s) => s.done) || window.confirm(`Swap ${exercise.name}? Its ticked sets will be removed.`)) onReplace()
          }}
        >
          <ArrowLeftRight size={18} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Remove ${exercise.name}`}
          variant="ghost"
          onClick={() => {
            if (!sets.some((s) => s.done) || window.confirm(`Remove ${exercise.name} and its ticked sets?`)) onRemove()
          }}
        >
          <Trash size={18} aria-hidden="true" />
        </IconButton>
      </div>

      <table className="mt-3 w-full table-fixed border-separate border-spacing-y-1">
        <colgroup>
          <col className="w-10" />
          <col />
          <col className="w-[74px]" />
          <col className="w-[58px]" />
          <col className="w-12" />
        </colgroup>
        <thead>
          <tr className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-faint">
            <th scope="col">Set</th>
            <th scope="col" className="pl-2 text-left">
              Previous
            </th>
            <th scope="col">{unit}</th>
            <th scope="col">Reps</th>
            <th scope="col">
              <span className="sr-only">Done</span>
              <Check size={14} className="mx-auto" aria-hidden="true" />
            </th>
          </tr>
        </thead>
        <tbody>
          {sets.map((s) => {
            const label = labels.get(s.id)!
            const prev = prevBySet.get(s.id)
            const pr = prs.get(s.id)
            const name = s.isWarmup ? 'Warm-up set' : `Set ${label}`
            const cell = cx('py-0.5', s.done && 'bg-accent/10')
            return (
              <tr key={s.id}>
                <td className={cx(cell, 'rounded-l-btn-sm')}>
                  <button
                    type="button"
                    aria-label={`${name} options`}
                    onClick={() => setOptionsFor(s)}
                    className={cx(
                      'num flex h-11 w-full items-center justify-center rounded-btn-sm text-[15px] font-extrabold active:bg-surface-2',
                      s.isWarmup ? 'text-flame' : 'text-fg',
                    )}
                  >
                    {label}
                  </button>
                </td>
                <td className={cx(cell, 'pl-2')}>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="num truncate text-[14px] font-semibold text-muted">
                      {prev ? formatSet(prev.kg, prev.reps, unit) : '—'}
                    </span>
                    {pr && (
                      <span
                        className="rounded-full bg-flame px-1.5 py-px text-[10px] font-extrabold uppercase tracking-[0.06em] text-on-accent"
                        title={pr.includes('e1rm') ? 'Best estimated 1RM ever' : 'Heaviest for these reps'}
                      >
                        PR<span className="sr-only">: personal record</span>
                      </span>
                    )}
                  </span>
                </td>
                <td className={cx(cell, 'px-0.5')}>
                  <SetValueInput
                    label={`${name} weight (${unit})`}
                    value={s.kg}
                    decimals
                    done={s.done}
                    placeholder="0"
                    format={(kg) => formatWeightValue(kg, unit)}
                    onValue={(v) => void updateSet(s.id, { kg: v === null ? null : weightToKg(v, unit) })}
                  />
                </td>
                <td className={cx(cell, 'px-0.5')}>
                  <SetValueInput
                    ref={(el) => {
                      if (el) repsRefs.current.set(s.id, el)
                      else repsRefs.current.delete(s.id)
                    }}
                    label={`${name} reps`}
                    value={s.reps}
                    decimals={false}
                    done={s.done}
                    placeholder={String(target.repMin)}
                    format={String}
                    onValue={(v) => {
                      if (v !== null) setNeedsReps(null)
                      void updateSet(s.id, { reps: v })
                    }}
                  />
                </td>
                <td className={cx(cell, 'rounded-r-btn-sm pl-1')}>
                  <button
                    type="button"
                    aria-label={`${name} done`}
                    aria-pressed={s.done}
                    onClick={() => void toggle(s)}
                    className={cx(
                      'flex h-11 w-11 items-center justify-center rounded-btn-sm border transition-colors',
                      s.done ? 'border-accent bg-accent text-on-accent' : 'border-border bg-surface-2 text-faint active:bg-border',
                    )}
                  >
                    <Check size={20} strokeWidth={3} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {needsReps && (
        <p role="alert" className="mt-1 text-[13px] font-semibold text-danger">
          Enter reps before ticking the set.
        </p>
      )}

      {notesOpen && <ExerciseNotes workoutId={workoutId} exerciseId={exercise.id} note={note} previous={previousNote} onAutoSaved={onNoteAutoSaved} />}

      <div className="mt-3 flex gap-2">
        <Button variant="surface" size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={() => void addSet(workoutId, exercise.id)}>
          Add set
        </Button>
        <Button
          variant={notesOpen ? 'surface' : 'ghost'}
          size="sm"
          aria-expanded={notesOpen}
          aria-label={previousNote && !notesOpen ? 'Notes (you left a note last time)' : undefined}
          icon={<NotebookPen size={16} aria-hidden="true" />}
          onClick={() => setNotesOpen((o) => !o)}
        >
          Notes
          {previousNote && !notesOpen && <span className="ml-0.5 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
        </Button>
        {allDone && onNext && (
          <Button size="sm" className="ml-auto" onClick={onNext}>
            Next
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>

      <BottomSheet open={optionsFor !== null} onClose={() => setOptionsFor(null)} title={optionsFor ? `Set ${labels.get(optionsFor.id) ?? ''}` : ''}>
        {optionsFor && (
          <div className="flex flex-col gap-3 p-4">
            <Button
              variant="surface"
              block
              onClick={() => {
                void updateSet(optionsFor.id, { isWarmup: !optionsFor.isWarmup })
                setOptionsFor(null)
              }}
            >
              {optionsFor.isWarmup ? 'Mark as working set' : 'Mark as warm-up'}
            </Button>
            <Button
              variant="danger"
              block
              icon={<Trash size={18} aria-hidden="true" />}
              onClick={() => {
                void deleteSet(optionsFor.id)
                setOptionsFor(null)
              }}
            >
              Delete set
            </Button>
          </div>
        )}
      </BottomSheet>
    </section>
  )
}

const savedTime = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/**
 * This session's note for the exercise, with last time's note above it. Saved with the Save button; as a safety net
 * an unsaved note is also saved when you leave the exercise, close notes or the app goes to the background
 * (`onAutoSaved` tells the screen so it can say so).
 */
function ExerciseNotes({
  workoutId,
  exerciseId,
  note,
  previous,
  onAutoSaved,
}: {
  workoutId: string
  exerciseId: string
  note: string
  previous: PreviousNote | null
  onAutoSaved?: () => void
}) {
  const [text, setText] = useState(note)
  const [saved, setSaved] = useState(note)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = text.trim() !== saved.trim()

  const latest = useRef({ text, saved })
  latest.current = { text, saved }

  const save = async () => {
    setSaving(true)
    try {
      await setExerciseNote(workoutId, exerciseId, text.trim())
      setSaved(text.trim())
      setText(text.trim())
      setSavedAt(Date.now())
    } finally {
      setSaving(false)
    }
  }

  // Safety net: never lose a note that wasn't saved with the button.
  useEffect(() => {
    const flush = () => {
      const { text: t, saved: s } = latest.current
      if (t.trim() === s.trim()) return false
      void setExerciseNote(workoutId, exerciseId, t.trim())
      latest.current = { text: t, saved: t }
      return true
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden' && flush()) setSaved(latest.current.text)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      if (flush()) onAutoSaved?.()
    }
  }, [workoutId, exerciseId, onAutoSaved])

  return (
    <div className="mt-3 flex flex-col gap-2">
      {previous && (
        <div className="rounded-btn-sm border border-border bg-surface-2 p-3">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">
            Last time · {formatShortDate(fromISODate(previous.date))} · {previous.workoutName}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[14px]">{previous.note}</p>
          {text.trim() !== previous.note && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 mt-1"
              icon={<CopyPlus size={16} aria-hidden="true" />}
              onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n${previous.note}` : previous.note))}
            >
              Use again
            </Button>
          )}
        </div>
      )}
      <label className="block">
        <span className="sr-only">Notes for this exercise today</span>
        <textarea
          className="input h-20 resize-none py-2 text-[15px] font-medium"
          placeholder={previous ? 'Today’s note…' : 'Seat height, grip, how it felt…'}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={cx('flex items-center gap-1 text-[13px] font-bold', dirty ? 'text-flame' : 'text-faint')}>
          {dirty ? (
            'Not saved yet'
          ) : savedAt ? (
            <>
              <Check size={14} aria-hidden="true" /> Saved {savedTime(savedAt)}
            </>
          ) : saved ? (
            <>
              <Check size={14} aria-hidden="true" /> Saved
            </>
          ) : null}
        </p>
        <Button size="sm" variant={dirty ? 'accent' : 'surface'} disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save note'}
        </Button>
      </div>
    </div>
  )
}
