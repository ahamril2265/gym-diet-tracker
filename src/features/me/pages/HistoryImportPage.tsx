import { useLiveQuery } from 'dexie-react-hooks'
import { CircleAlert, CircleCheck, FileUp, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../../components/Button'
import { Segmented } from '../../../components/Segmented'
import { Select } from '../../../components/Select'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { loadAchievements } from '../../../db/achievements'
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../../../db/seed/exercises'
import type { Equipment, Muscle, WeightUnit } from '../../../db/types'
import { alreadyImported, countImported, importHistory, removeImported, usesTwoDumbbells, type ExerciseChoice } from '../../../db/workoutImport'
import { useExerciseMap, useSettings } from '../../../hooks/useAppData'
import { guessExercise, historyMatcher, isAssisted, parseWorkoutHistory, type WorkoutHistory } from '../../../lib/workoutImport'
import { quietly } from '../../achievements/seen'
import { ExercisePickerSheet } from '../../exercises/ExercisePickerSheet'
import { MePage } from '../MePage'

/** What happens to an exercise the library doesn't have. */
type Fix = { kind: 'create'; muscle: Muscle | ''; equipment: Equipment } | { kind: 'use'; exerciseId: string } | { kind: 'skip' }

const APP = { hevy: 'Hevy', strong: 'Strong' }
const day = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const n = (v: number) => v.toLocaleString('en-IN')
const count = (v: number, one: string) => `${n(v)} ${one}${v === 1 ? '' : 's'}`

/** Bring workout history over from Hevy or Strong: pick the exported file, check it, import. */
export default function HistoryImportPage() {
  const exercises = useExerciseMap()
  const settings = useSettings()
  const existing = useLiveQuery(countImported)
  const [file, setFile] = useState<{ history: WorkoutHistory; have: number } | null>(null)
  const [fixes, setFixes] = useState<Record<string, Fix>>({})
  const [unit, setUnit] = useState<WeightUnit>('kg')
  const [dumbbells, setDumbbells] = useState<'each' | 'both'>('each')
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const matcher = useMemo(() => (exercises ? historyMatcher([...exercises.values()]) : null), [exercises])

  if (!exercises || !settings || !matcher) return <ScreenSkeleton />

  const open = async (f: File) => {
    setError(null)
    setDone(null)
    setFile(null)
    const r = parseWorkoutHistory(await f.text())
    if (!r.ok) return setError(r.error)
    const next: Record<string, Fix> = {}
    for (const e of r.history.exercises) {
      const match = matcher(e.name)
      next[e.name] = match ? { kind: 'use', exerciseId: match.id } : { kind: 'create', ...guessExercise(e.name) }
    }
    setFixes(next)
    setUnit(r.history.unit ?? settings.weightUnit)
    setFile({ history: r.history, have: await alreadyImported(r.history) })
  }

  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    setError(null)
    try {
      // Badges earned by old workouts are counted, not announced one by one.
      setDone(await quietly(fn, loadAchievements))
      setFile(null)
    } catch (e) {
      setError(`That didn’t work, and nothing was changed: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      const choices = new Map<string, ExerciseChoice>()
      for (const [name, f] of Object.entries(fixes)) {
        if (f.kind === 'use') choices.set(name, { exerciseId: f.exerciseId })
        else if (f.kind === 'create') choices.set(name, { create: { name, muscle: f.muscle as Muscle, equipment: f.equipment } })
        else choices.set(name, { skip: true })
      }
      const r = await importHistory(file!.history, { choices, unit, dumbbells })
      return `Added ${count(r.workouts, 'workout')} with ${count(r.sets, 'set')}.`
    })

  const history = file?.history
  const fresh = history ? history.workouts.length - file.have : 0
  const missing = Object.values(fixes).filter((f) => f.kind === 'create' && !f.muscle).length
  const fixOf = (name: string) => fixes[name]!
  const matched = (history?.exercises ?? []).filter((e) => matcher(e.name))
  const unknown = (history?.exercises ?? []).filter((e) => !matcher(e.name))
  const askDumbbells = (history?.exercises ?? []).some((e) => {
    const f = fixOf(e.name)
    const ex = f.kind === 'use' ? exercises.get(f.exerciseId) : f.kind === 'create' ? { id: '', equipment: f.equipment } : undefined
    return ex && usesTwoDumbbells(ex)
  })
  const set = (name: string, f: Fix) => setFixes((all) => ({ ...all, [name]: f }))

  const row = ({ name, sets }: { name: string; sets: number }) => {
    const f = fixOf(name)
    const used = f.kind === 'use' ? exercises.get(f.exerciseId)?.name : null
    return (
      <li key={name} className="flex flex-col gap-2 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-[14px] font-bold">{name}</span>
          <span className="num shrink-0 text-[12px] text-muted">{count(sets, 'set')}</span>
        </div>
        <p className="text-[13px] text-muted">
          {f.kind === 'use' ? `Saved as ${used}` : f.kind === 'skip' ? 'Left out' : 'Added as your own exercise'}
          {f.kind !== 'skip' && isAssisted(name) && ', without the weight (it’s the help you got, not what you lifted)'}
        </p>
        {f.kind === 'create' && (
          <div className="grid grid-cols-2 gap-2">
            <Select aria-label={`Muscle for ${name}`} value={f.muscle} onChange={(e) => set(name, { ...f, muscle: e.target.value as Muscle })}>
              <option value="">Muscle…</option>
              {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
                <option key={m} value={m}>
                  {MUSCLE_LABEL[m]}
                </option>
              ))}
            </Select>
            <Select aria-label={`Equipment for ${name}`} value={f.equipment} onChange={(e) => set(name, { ...f, equipment: e.target.value as Equipment })}>
              {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((q) => (
                <option key={q} value={q}>
                  {EQUIPMENT_LABEL[q]}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="-ml-2 flex flex-wrap">
          <Button size="sm" variant="ghost" onClick={() => setPickFor(name)}>
            {f.kind === 'use' ? 'Change' : 'Pick from library'}
          </Button>
          {f.kind !== 'create' && (
            <Button size="sm" variant="ghost" onClick={() => set(name, { kind: 'create', ...guessExercise(name) })}>
              Add as new
            </Button>
          )}
          {f.kind !== 'skip' && (
            <Button size="sm" variant="ghost" onClick={() => set(name, { kind: 'skip' })}>
              Leave out
            </Button>
          )}
        </div>
      </li>
    )
  }

  return (
    <MePage title="Import workouts" eyebrow="Backup & data" home="/me/data">
      <section className="card flex flex-col gap-3 p-5" aria-labelledby="hi-1">
        <h2 id="hi-1" className="h-display text-[24px]">
          From Hevy or Strong
        </h2>
        <p className="text-[14px] text-muted">
          In Hevy or Strong, look in the settings for an option to export your data, and save the .csv file on this phone. Then
          pick it here. The file is read on your phone and isn’t sent anywhere.
        </p>
        <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-btn bg-accent px-5 text-[15px] font-extrabold text-on-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
          <input
            type="file"
            accept=".csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain,application/octet-stream"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void open(f).catch(() => setError('That file couldn’t be read.'))
            }}
          />
          <FileUp size={18} aria-hidden="true" /> {file ? 'Pick another file' : 'Pick the file'}
        </label>
        {error && (
          <p role="alert" className="flex items-start gap-2 text-[14px] font-semibold text-danger">
            <CircleAlert size={18} className="mt-px shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        {done && (
          <p role="status" className="flex items-start gap-2 text-[14px] font-semibold">
            <CircleCheck size={18} className="mt-px shrink-0 text-accent" aria-hidden="true" />
            <span>
              {done}{' '}
              <Link to="/progress" className="font-extrabold text-accent">
                See Progress
              </Link>
            </span>
          </p>
        )}
      </section>

      {history && (
        <>
          <section className="card flex flex-col gap-4 p-5" aria-labelledby="hi-2">
            <div>
              <h2 id="hi-2" className="h-display text-[24px]">
                {APP[history.source]}: {count(history.workouts.length, 'workout')}
              </h2>
              <p className="mt-1 text-[14px] text-muted">
                {day(history.workouts[0]!.startedAt)} to {day(history.workouts[history.workouts.length - 1]!.startedAt)}
                {file.have > 0 && ` · ${n(file.have)} already here, so ${fresh ? `${n(fresh)} will be added` : 'there’s nothing new to add'}`}
                {history.skipped > 0 && ` · ${count(history.skipped, 'empty or unreadable row')} left out`}
              </p>
            </div>
            <Segmented
              legend={history.unit ? 'Weights in the file' : 'Weights in the file (it doesn’t say, so please check)'}
              options={[
                { value: 'kg', label: 'kg' },
                { value: 'lb', label: 'lb' },
              ]}
              value={unit}
              onChange={setUnit}
            />
            {askDumbbells && (
              <Segmented
                legend="How you entered dumbbell weights there"
                options={[
                  { value: 'each', label: 'One dumbbell' },
                  { value: 'both', label: 'Both together' },
                ]}
                value={dumbbells}
                onChange={setDumbbells}
              />
            )}
            <p className="text-[13px] text-muted">Barbell and Smith weights are read as the full weight, bar included.</p>
          </section>

          {unknown.length > 0 && (
            <section className="card p-5" aria-labelledby="hi-3">
              <h2 id="hi-3" className="h-display text-[24px]">
                Not in your library ({unknown.length})
              </h2>
              <p className="mt-1 text-[13px] text-muted">These are added as your own exercises. Check the muscle and equipment, or pick one from your library.</p>
              <ul className="mt-1 divide-y divide-divider">{unknown.map(row)}</ul>
            </section>
          )}

          {matched.length > 0 && (
            <details className="card p-5">
              <summary className="cursor-pointer text-[15px] font-bold">Found in your library ({matched.length})</summary>
              <ul className="mt-1 divide-y divide-divider">{matched.map(row)}</ul>
            </details>
          )}

          <div className="flex flex-col gap-2">
            {missing > 0 && <p className="text-[13px] font-semibold text-flame">Choose a muscle for {count(missing, 'exercise')} first.</p>}
            <Button block disabled={busy || missing > 0 || fresh === 0} onClick={() => void save()}>
              {busy ? 'Importing…' : fresh ? `Import ${count(fresh, 'workout')}` : 'Nothing new to import'}
            </Button>
            <p className="text-[12px] text-faint">Workouts you logged here stay as they are.</p>
          </div>
        </>
      )}

      {!!existing && !history && (
        <section className="card flex flex-col gap-3 p-5" aria-labelledby="hi-4">
          <h2 id="hi-4" className="h-display text-[24px]">
            {count(existing, 'imported workout')}
          </h2>
          <p className="text-[14px] text-muted">If something looks wrong, take them all out and import again. Workouts you logged here stay.</p>
          <Button
            variant="surface"
            className="self-start"
            disabled={busy}
            icon={<Trash2 size={18} aria-hidden="true" />}
            onClick={() => {
              if (!window.confirm(`Remove ${count(existing, 'imported workout')} and their sets? You can import the file again.`)) return
              void run(async () => `Removed ${count(await removeImported(), 'workout')}.`)
            }}
          >
            Remove imported workouts
          </Button>
        </section>
      )}

      <ExercisePickerSheet
        open={pickFor !== null}
        title="Save as"
        onClose={() => setPickFor(null)}
        onPick={(exerciseId) => {
          if (pickFor) set(pickFor, { kind: 'use', exerciseId })
          setPickFor(null)
        }}
      />
    </MePage>
  )
}
