import type { Equipment, Exercise, Muscle, WeightUnit } from '../db/types'
import { libraryMatcher } from './routineImport'
import { KG_PER_LB, round } from './units'

/*
 * Reading the workout history that Hevy and Strong export as a CSV file. Neither publishes its format and it has
 * changed over time, so columns are found by name, and separators, dates and units are worked out from the file.
 * Everything here is pure; db/workoutImport.ts saves the result.
 */

export type ImportSource = 'hevy' | 'strong'

export interface HistorySet {
  exercise: string
  /** As written in the file, in the file's unit. `null` = no weight. */
  weight: number | null
  reps: number | null
  seconds: number | null
  warmup: boolean
  rpe?: number
}

export interface HistoryWorkout {
  /** The same for the same workout every time, so importing twice adds nothing. */
  id: string
  name: string
  startedAt: number
  endedAt: number
  notes: string
  exerciseNotes: Record<string, string>
  sets: HistorySet[]
}

export interface WorkoutHistory {
  source: ImportSource
  /** `null` when the file doesn't say. */
  unit: WeightUnit | null
  workouts: HistoryWorkout[]
  /** Every exercise name in the file, most used first. */
  exercises: { name: string; sets: number }[]
  /** Sets left out because they had neither reps nor a time. */
  skipped: number
}

export type HistoryResult = { ok: true; history: WorkoutHistory } | { ok: false; error: string }

/** Marks workouts that came from another app. */
export const IMPORT_ID = 'import-'

/** CSV text → rows. Handles quoted fields, line breaks inside quotes, and `,` `;` or tab as the separator. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, '')
  const head = s.slice(0, s.search(/\r|\n|$/))
  const count = (c: string) => head.split(c).length
  const sep = [',', ';', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a))
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const endRow = () => {
    row.push(field)
    if (row.some((f) => f.trim())) rows.push(row)
    row = []
    field = ''
  }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (quoted) {
      if (c !== '"') field += c
      else if (s[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (c === '"' && !field.trim()) {
      field = ''
      quoted = true
    } else if (c === sep) {
      row.push(field)
      field = ''
    } else if (c === '\n') endRow()
    else if (c !== '\r') field += c
  }
  endRow()
  return rows
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** "2025-03-28 17:29:05", "28 Mar 2025, 17:29" or "Mar 28, 2025, 5:29 PM", as local time. */
export function parseWhen(text: string): number | null {
  const s = text.trim()
  let ymd: [number, number, number] | null = null
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s)
  if (m) ymd = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (!m) {
    m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i.exec(s)
    if (m) ymd = [Number(m[3]), MONTHS.indexOf(m[2]!.toLowerCase()) + 1, Number(m[1])]
  }
  if (!m) {
    m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(s)
    if (m) ymd = [Number(m[3]), MONTHS.indexOf(m[1]!.toLowerCase()) + 1, Number(m[2])]
  }
  if (!m || !ymd) return null
  const t = /(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]m)?/i.exec(s.slice(m[0].length))
  let hour = t ? Number(t[1]) : 12
  if (t?.[4]) hour = (hour % 12) + (t[4].toLowerCase() === 'pm' ? 12 : 0)
  const [y, mo, d] = ymd
  const date = new Date(y, mo - 1, d, hour, t ? Number(t[2]) : 0, t?.[3] ? Number(t[3]) : 0)
  return date.getMonth() === mo - 1 && date.getDate() === d && hour < 24 ? date.getTime() : null
}

/** "1h 5m", "45m", "50s", "01:02:00" or plain seconds → milliseconds. */
export function parseDuration(text: string): number | null {
  const s = text.trim().toLowerCase()
  if (!s) return null
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) * 1000
  const clock = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(s)
  if (clock) return clock[3] ? (Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3])) * 1000 : (Number(clock[1]) * 60 + Number(clock[2])) * 1000
  const part = (unit: string) => Number(new RegExp(`(\\d+)\\s*${unit}`).exec(s)?.[1] ?? 0)
  const ms = (part('h') * 3600 + part('m') * 60 + part('s')) * 1000
  return ms || null
}

function num(text: string | undefined): number | null {
  const s = (text ?? '').trim().replace(/^(\d+),(\d{1,3})$/, '$1.$2')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Short and stable, for ids. */
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

const HOUR = 3_600_000

export function parseWorkoutHistory(text: string): HistoryResult {
  const [header, ...rows] = parseCsv(text)
  const cols = (header ?? []).map((h) => h.trim().toLowerCase())
  const find = (...names: string[]) => names.map((n) => cols.indexOf(n)).find((i) => i >= 0) ?? -1

  const hevy = cols.includes('exercise_title')
  if (!hevy && !(cols.includes('exercise name') && cols.includes('date'))) {
    return { ok: false, error: 'This doesn’t look like a workout export from Hevy or Strong. Pick the .csv file, exported with the app set to English.' }
  }
  const col = hevy
    ? {
        start: find('start_time'),
        end: find('end_time'),
        duration: -1,
        name: find('title'),
        notes: find('description'),
        exercise: find('exercise_title'),
        exerciseNotes: find('exercise_notes'),
        type: find('set_type'),
        weight: find('weight_kg', 'weight_lbs', 'weight_lb'),
        reps: find('reps'),
        seconds: find('duration_seconds'),
        rpe: find('rpe'),
      }
    : {
        start: find('date'),
        end: -1,
        duration: find('duration', 'workout duration', 'duration (sec)'),
        name: find('workout name'),
        notes: find('workout notes'),
        exercise: find('exercise name'),
        exerciseNotes: find('notes'),
        type: find('set order'),
        weight: find('weight', 'weight (kg)', 'weight (lbs)', 'weight (lb)'),
        reps: find('reps'),
        seconds: find('seconds'),
        rpe: find('rpe'),
      }
  if (col.start < 0 || col.weight < 0 || col.reps < 0) return { ok: false, error: 'Some columns are missing from this file (date, weight or reps).' }

  const unitCol = find('weight unit')
  const unitText = `${cols[col.weight]} ${unitCol >= 0 ? (rows.find((r) => r[unitCol]?.trim())?.[unitCol] ?? '') : ''}`
  const unit: WeightUnit | null = /lb/i.test(unitText) ? 'lb' : /kg/i.test(unitText) ? 'kg' : null

  const source: ImportSource = hevy ? 'hevy' : 'strong'
  const workouts = new Map<string, HistoryWorkout>()
  const used = new Map<string, number>()
  let skipped = 0
  let badDates = 0
  for (const r of rows) {
    const cell = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    const exercise = cell(col.exercise)
    const type = cell(col.type).toLowerCase()
    if (!exercise || /rest timer/.test(type)) continue
    const startedAt = parseWhen(cell(col.start))
    if (startedAt === null) {
      badDates++
      continue
    }
    const name = (cell(col.name) || 'Workout').slice(0, 60)
    const id = `${IMPORT_ID}${source}-${hash(`${cell(col.start)}|${name}`)}-${startedAt.toString(36)}`
    let w = workouts.get(id)
    if (!w) {
      const end = parseWhen(cell(col.end)) ?? startedAt + (parseDuration(cell(col.duration)) ?? HOUR)
      // A timer left running, or an end before the start: an hour is closer than either.
      const endedAt = end > startedAt && end - startedAt < 12 * HOUR ? end : startedAt + HOUR
      w = { id, name, startedAt, endedAt, notes: cell(col.notes), exerciseNotes: {}, sets: [] }
      workouts.set(id, w)
    }
    const note = cell(col.exerciseNotes)
    const known = w.exerciseNotes[exercise]
    if (note && !known?.split('\n').includes(note)) w.exerciseNotes[exercise] = known ? `${known}\n${note}` : note
    if (type === 'note') continue

    const reps = num(cell(col.reps))
    const seconds = num(cell(col.seconds))
    if (!reps && !seconds) {
      skipped++
      continue
    }
    const rpe = num(cell(col.rpe))
    w.sets.push({
      exercise,
      weight: num(cell(col.weight)) || null,
      reps: reps ? Math.round(reps) : null,
      seconds: seconds || null,
      warmup: type === 'w' || type.startsWith('warm'),
      ...(rpe ? { rpe } : {}),
    })
    used.set(exercise, (used.get(exercise) ?? 0) + 1)
  }

  const list = [...workouts.values()].filter((w) => w.sets.length).sort((a, b) => a.startedAt - b.startedAt)
  if (!list.length) return { ok: false, error: badDates ? 'The dates in this file couldn’t be read. Export it with the app set to English.' : 'There are no logged sets in this file.' }
  return {
    ok: true,
    history: { source, unit, workouts: list, exercises: [...used].map(([name, sets]) => ({ name, sets })).sort((a, b) => b.sets - a.sets), skipped: skipped + badDates },
  }
}

const EQUIPMENT_WORDS: [RegExp, Equipment][] = [
  [/smith/i, 'smith'],
  [/e-?z[ -]?bar/i, 'ez-bar'],
  [/dumbbell|\bdb\b/i, 'dumbbell'],
  [/kettlebell|\bkb\b/i, 'kettlebell'],
  [/barbell|trap[ -]?bar|t-bar|landmine/i, 'barbell'],
  [/cable|pulldown|pushdown/i, 'cable'],
  [/\bband/i, 'band'],
  [/machine|leg press|hack squat|leg curl|leg extension|treadmill|elliptical|bike|cycling|rowing|stair/i, 'machine'],
]

const equipmentIn = (s: string) => EQUIPMENT_WORDS.find(([re]) => re.test(s))?.[1] ?? null

/** Both apps count the help as the weight here, so more would look like stronger. */
export const isAssisted = (name: string) => /assisted/i.test(name)

/** Common Hevy and Strong names whose words differ from this library's. */
export const KNOWN_NAMES: Record<string, string> = {
  'incline bench press (dumbbell)': 'incline-db-press',
  'incline bench press (smith machine)': 'smith-incline-press',
  'incline chest press (machine)': 'incline-machine-press',
  'decline bench press (dumbbell)': 'decline-db-press',
  'incline chest fly (dumbbell)': 'incline-db-fly',
  'squat (barbell)': 'back-squat',
  'full squat': 'back-squat',
  'squat (smith machine)': 'smith-squat',
  'squat (bodyweight)': 'bodyweight-squat',
  'bicep curl (barbell)': 'barbell-curl',
  'bicep curl (dumbbell)': 'db-curl',
  'bicep curl (cable)': 'cable-curl',
  'bicep curl (machine)': 'machine-curl',
  'bent over row (barbell)': 'barbell-row',
  'dumbbell row': 'db-row',
  'bent over one arm row (dumbbell)': 'db-row',
  'lat pulldown (machine)': 'machine-pulldown',
  'seated cable row - v grip (cable)': 'seated-cable-row',
  'seated row (cable)': 'seated-cable-row',
  'seated row (machine)': 'machine-row',
  'triceps rope pushdown': 'rope-pushdown',
  'triceps dip': 'dips',
  'chest dip': 'dips',
  'butterfly (pec deck)': 'pec-deck',
  'chest fly (machine)': 'pec-deck',
  'chest fly (dumbbell)': 'db-fly',
  'cable fly crossovers': 'cable-fly',
  'cable crossover': 'cable-fly',
  'reverse fly (dumbbell)': 'rear-delt-fly',
  'rear delt reverse fly (dumbbell)': 'rear-delt-fly',
  'reverse fly (machine)': 'reverse-pec-deck',
  'rear delt reverse fly (machine)': 'reverse-pec-deck',
  'calf press (machine)': 'leg-press-calf-raise',
  treadmill: 'treadmill-run',
  cycling: 'bike-steady',
}

/**
 * Finds a Hevy/Strong name like "Bench Press (Dumbbell)" in the library. The equipment in brackets has to agree,
 * so a dumbbell lift is never counted as the barbell one.
 */
export function historyMatcher(library: Exercise[]): (name: string) => Exercise | null {
  const byName = new Map(library.map((e) => [e.name.trim().toLowerCase(), e]))
  const match = libraryMatcher(library)
  return (name) => {
    const same = byName.get(name.trim().toLowerCase())
    if (same) return same
    const known = KNOWN_NAMES[name.trim().toLowerCase()]
    if (known) return library.find((e) => e.id === known) ?? null
    if (isAssisted(name)) return null
    const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(name)
    if (!m) return match(name)
    const [, base, inside] = m as unknown as [string, string, string]
    const equipment = equipmentIn(inside)
    // "(Weighted)" is the same bodyweight exercise with added weight; other words ("Wide Grip") matter.
    if (!equipment) return /weighted|bodyweight/i.test(inside) ? fits(match(base), 'bodyweight') : match(`${inside} ${base}`)
    return fits(match(`${inside} ${base}`), equipment) ?? fits(match(base), equipment)
  }
}

const fits = (e: Exercise | null, equipment: Equipment) => (e?.equipment === equipment ? e : null)

const MUSCLE_WORDS: [RegExp, Muscle][] = [
  [/stretch|mobility|yoga|foam/i, 'mobility'],
  [/running|treadmill|cycling|bike|elliptical|rowing|stair|walking$|jump rope|swimming|hiking|cardio|hiit/i, 'cardio'],
  [/wrist|forearm|grip/i, 'forearms'],
  [/shrug/i, 'traps'],
  [/calf|calves/i, 'calves'],
  [/leg curl|hamstring|romanian|rdl|stiff|good ?morning|nordic|back extension|hyperextension/i, 'hamstrings'],
  [/hip thrust|glute|kickback.*glute|hip abduct|hip adduct|sumo/i, 'glutes'],
  [/squat|lunge|leg press|leg extension|step[ -]?up/i, 'quads'],
  [/crunch|plank|\babs?\b|sit[ -]?up|leg raise|knee raise|russian|woodchop|oblique|core|hollow/i, 'abs'],
  [/tricep|skull|pushdown|\bdips?\b|jm press|close[ -]grip bench/i, 'triceps'],
  [/lateral raise|shoulder|overhead press|military|arnold|face pull|rear delt|reverse fly|front raise|upright|push press/i, 'shoulders'],
  [/curl/i, 'biceps'],
  [/row\b|pull[ -]?up|chin[ -]?up|pulldown|deadlift|pullover|\blats?\b/i, 'back'],
  [/bench|chest|fly|push[ -]?up|pec|press/i, 'chest'],
]

/** A first guess at a new exercise's details, for the user to check. */
export function guessExercise(name: string): { muscle: Muscle | ''; equipment: Equipment } {
  const inside = /\(([^)]*)\)\s*$/.exec(name)?.[1]
  return { muscle: MUSCLE_WORDS.find(([re]) => re.test(name))?.[1] ?? '', equipment: (inside && equipmentIn(inside)) || equipmentIn(name) || 'bodyweight' }
}

/** What's logged for a set in this app: kg, and reps (or the time, for exercises counted in seconds or minutes). */
export function toLogged(s: HistorySet, exerciseName: string, unit: WeightUnit): { kg: number | null; reps: number } {
  const kg = s.weight === null || isAssisted(s.exercise) ? null : unit === 'kg' ? s.weight : round(s.weight * KG_PER_LB, 3)
  const seconds = s.seconds ?? 0
  const reps = /\(minutes/i.test(exerciseName) ? (s.seconds ? seconds / 60 : (s.reps ?? 0)) : /\(seconds/i.test(exerciseName) ? s.seconds || (s.reps ?? 0) : (s.reps ?? seconds)
  return { kg, reps: Math.max(1, Math.round(reps)) }
}
