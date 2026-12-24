import type { Equipment, Exercise, Muscle, PlanMode } from '../db/types'
import { extractJson, isObject } from './aiJson'
import { MAX_ROTATIONS } from './calc/rotation'

/*
 * Importing a training plan designed by an AI chat. The app hands the user a prompt (with the exact exercise
 * names in their library and the JSON format); the user pastes the AI's whole reply back. Everything here is
 * pure: find the JSON in the reply, check it, and match exercise names to the library.
 */

export const IMPORT_FORMAT = 'gym-diet-tracker/routines@1'

const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'traps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs', 'cardio', 'mobility']
const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'ez-bar', 'kettlebell', 'smith', 'band']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export const LIMITS = { routines: 14, exercises: 20, name: 24, sets: [1, 10], reps: [1, 100] } as const

/** The prompt to paste into any AI chat. Lists the library so the AI uses names the app knows. */
export function buildImportPrompt(library: Pick<Exercise, 'name' | 'muscle'>[]): string {
  const byMuscle = MUSCLES.map((m) => {
    const names = library.filter((e) => e.muscle === m).map((e) => e.name)
    return names.length ? `- ${m[0]!.toUpperCase()}${m.slice(1)}: ${names.join(', ')}` : null
  }).filter(Boolean)

  return `You're helping me design a gym training plan that I'll import into my workout tracker app.

ABOUT ME (I've filled this in):
- Goal: [e.g. build muscle / get stronger / lose fat]
- Experience: [beginner / intermediate / advanced]
- Days per week I can train: [e.g. 4]
- Time per session: [e.g. 60 minutes]
- Equipment: [e.g. full gym / dumbbells only]
- Injuries or things to avoid: [e.g. none]
- Plan type: [rotation = I do the routines in order whenever I train / weekdays = fixed days]
- How long I'll follow it (rotation only): [e.g. 4 rotations, then I'll change plan / no limit]

First design the plan and explain it briefly. Then give the plan as JSON for the app, following these rules exactly:

1. Put the JSON in ONE \`\`\`json code block. Only JSON inside it: no comments, no trailing commas, straight double quotes.
2. Use exactly this structure:
{
  "format": "${IMPORT_FORMAT}",
  "planName": "Push Pull Legs",
  "planType": "rotation",
  "rotations": 4,
  "routines": [
    {
      "name": "Push",
      "weekdays": [],
      "exercises": [
        { "name": "Bench Press", "sets": 4, "repMin": 6, "repMax": 8 },
        { "name": "Lateral Raise", "sets": 3, "repMin": 12, "repMax": 15 }
      ]
    }
  ]
}
3. "planType" is "rotation" or "weekdays".
   - rotation: list the routines in the order they should be done; leave "weekdays" empty.
   - weekdays: give each routine its days from "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun". A day can have only one routine; days without one are rest days.
   "rotations" is for rotation plans only: how many times to go through all the routines before changing plan, a whole number from 1 to ${MAX_ROTATIONS}. Use null for no limit, and for weekday plans.
4. Up to ${LIMITS.routines} routines. Routine names at most ${LIMITS.name} characters. 1 to ${LIMITS.exercises} exercises per routine.
5. "sets" is a whole number from ${LIMITS.sets[0]} to ${LIMITS.sets[1]}. "repMin" and "repMax" are whole numbers from ${LIMITS.reps[0]} to ${LIMITS.reps[1]}, with repMin ≤ repMax (same value for a fixed count; seconds for timed holds).
6. Use exercise names EXACTLY as written in this list (my app's exercise library):
${byMuscle.join('\n')}
7. Only if an exercise is really needed and isn't in the list, add it with "new": true plus "muscle" (one of: ${MUSCLES.join(', ')}), "equipment" (one of: ${EQUIPMENT.join(', ')}) and "compound" (true or false). Example:
   { "name": "Cable Y-Raise", "sets": 3, "repMin": 12, "repMax": 15, "new": true, "muscle": "shoulders", "equipment": "cable", "compound": false }
`
}

export interface ImportedExercise {
  /** Name as the AI wrote it. */
  name: string
  sets: number
  repMin: number
  repMax: number
  /** Library match, if any. */
  match: Exercise | null
  /** What the AI said about an exercise that isn't in the library (used to add it as a custom exercise). */
  suggested: { muscle: Muscle | null; equipment: Equipment | null; isCompound: boolean }
}

export interface ImportedRoutine {
  name: string
  /** `Date#getDay()` indexes (weekday plans only). */
  weekdays: number[]
  exercises: ImportedExercise[]
}

export interface ImportedPlan {
  name: string
  mode: PlanMode
  /** Rotations before changing plan; `null` = no limit. */
  rotations: number | null
  routines: ImportedRoutine[]
  /** Things fixed up on the way in (shown, but don't block the import). */
  warnings: string[]
}

export type ImportResult = { ok: true; plan: ImportedPlan } | { ok: false; errors: string[] }

export { extractJson }

export function parseRoutineImport(text: string, library: Exercise[]): ImportResult {
  let raw: unknown
  try {
    raw = extractJson(text)
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] }
  }
  const errors: string[] = []
  const warnings: string[] = []
  const obj = isObject(raw) ? raw : {}
  if (!isObject(raw)) return { ok: false, errors: ['The routine data should be a JSON object with "routines".'] }

  const typeRaw = String(obj.planType ?? obj.mode ?? 'rotation').toLowerCase()
  const mode: PlanMode = typeRaw.startsWith('week') ? 'week' : 'rotation'
  if (!['rotation', 'weekdays', 'weekday', 'week'].includes(typeRaw)) warnings.push(`Plan type "${typeRaw}" isn't known; using rotation.`)

  let rotations: number | null = null
  if (mode === 'rotation' && obj.rotations != null && !/^\s*(no limit|none|null|)\s*$/i.test(String(obj.rotations))) {
    const n = wholeNumber(obj.rotations)
    if (n !== null && n >= 1 && n <= MAX_ROTATIONS) rotations = n
    else warnings.push(`"rotations" should be a whole number from 1 to ${MAX_ROTATIONS}; using no limit.`)
  }

  const routinesRaw = obj.routines
  if (!Array.isArray(routinesRaw) || routinesRaw.length === 0) return { ok: false, errors: ['No routines found ("routines" should be a list).'] }
  if (routinesRaw.length > LIMITS.routines) errors.push(`Too many routines: ${routinesRaw.length} (at most ${LIMITS.routines}).`)

  const matcher = libraryMatcher(library)
  const usedDays = new Map<number, string>()
  const routines: ImportedRoutine[] = []

  routinesRaw.slice(0, LIMITS.routines).forEach((r, ri) => {
    const label = `Routine ${ri + 1}`
    if (!isObject(r)) return void errors.push(`${label} isn't an object.`)
    let name = typeof r.name === 'string' ? r.name.trim() : ''
    if (!name) return void errors.push(`${label} has no name.`)
    if (name.length > LIMITS.name) {
      warnings.push(`"${name}" was shortened to ${LIMITS.name} characters.`)
      name = name.slice(0, LIMITS.name).trim()
    }

    const weekdays: number[] = []
    if (mode === 'week') {
      const list = Array.isArray(r.weekdays) ? r.weekdays : r.weekdays ? [r.weekdays] : []
      for (const d of list) {
        const dow = parseWeekday(d)
        if (dow === null) {
          errors.push(`"${name}": "${String(d)}" isn't a weekday (use Mon, Tue, Wed, Thu, Fri, Sat, Sun).`)
          continue
        }
        const other = usedDays.get(dow)
        if (other && other !== name) errors.push(`${DAYS[dow]![0]!.toUpperCase()}${DAYS[dow]!.slice(1)} has two routines: "${other}" and "${name}".`)
        usedDays.set(dow, name)
        if (!weekdays.includes(dow)) weekdays.push(dow)
      }
    }

    const exRaw = Array.isArray(r.exercises) ? r.exercises : []
    if (exRaw.length === 0) return void errors.push(`"${name}" has no exercises.`)
    if (exRaw.length > LIMITS.exercises) errors.push(`"${name}" has ${exRaw.length} exercises (at most ${LIMITS.exercises}).`)

    const exercises: ImportedExercise[] = []
    exRaw.slice(0, LIMITS.exercises).forEach((e, ei) => {
      const where = `"${name}", exercise ${ei + 1}`
      if (!isObject(e) || typeof e.name !== 'string' || !e.name.trim()) return void errors.push(`${where} has no name.`)
      const exName = e.name.trim()
      const sets = wholeNumber(e.sets)
      const reps = parseReps(e)
      if (sets === null || sets < LIMITS.sets[0] || sets > LIMITS.sets[1]) errors.push(`"${name}" → ${exName}: sets should be ${LIMITS.sets[0]}–${LIMITS.sets[1]}.`)
      if (!reps) errors.push(`"${name}" → ${exName}: reps should be whole numbers ${LIMITS.reps[0]}–${LIMITS.reps[1]} (repMin ≤ repMax).`)
      const muscle = MUSCLES.includes(e.muscle as Muscle) ? (e.muscle as Muscle) : null
      const equipment = EQUIPMENT.includes(e.equipment as Equipment) ? (e.equipment as Equipment) : null
      exercises.push({
        name: exName,
        sets: sets ?? 3,
        repMin: reps?.[0] ?? 8,
        repMax: reps?.[1] ?? 12,
        match: matcher(exName),
        suggested: { muscle, equipment, isCompound: e.compound === true },
      })
    })
    routines.push({ name, weekdays, exercises })
  })

  const names = routines.map((r) => r.name.toLowerCase())
  if (new Set(names).size !== names.length) warnings.push('Two routines have the same name.')

  if (errors.length) return { ok: false, errors }
  const planName = typeof obj.planName === 'string' && obj.planName.trim() ? obj.planName.trim().slice(0, 40) : 'Imported plan'
  return { ok: true, plan: { name: planName, mode, rotations, routines, warnings } }
}

function wholeNumber(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v.trim()) : v
  return typeof n === 'number' && Number.isInteger(n) ? n : null
}

/** repMin/repMax, or a "reps" value like 8, "8", "6-8" or "6–8 reps". */
function parseReps(e: Record<string, unknown>): [number, number] | null {
  let min = wholeNumber(e.repMin)
  let max = wholeNumber(e.repMax)
  if (min === null && max === null && e.reps !== undefined) {
    const m = String(e.reps).match(/^\s*(\d+)\s*(?:(?:-|–|—|to)\s*(\d+))?/i)
    if (m) {
      min = Number(m[1])
      max = m[2] ? Number(m[2]) : min
    }
  }
  min ??= max
  max ??= min
  if (min === null || max === null) return null
  if (min < LIMITS.reps[0] || max > LIMITS.reps[1] || min > max) return null
  return [min, max]
}

function parseWeekday(v: unknown): number | null {
  if (typeof v !== 'string') return null
  const s = v.trim().toLowerCase()
  if (s.length < 2) return null
  const i = DAYS.findIndex((d, n) => s.startsWith(d) || ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][n]!.startsWith(s))
  return i === -1 ? null : i
}

const WORD_SYNONYMS: Record<string, string> = {
  db: 'dumbbell',
  dbs: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  tricep: 'triceps',
  bicep: 'biceps',
  pulldowns: 'pulldown',
  pushups: 'push up',
  pullups: 'pull up',
  chinups: 'chin up',
  ez: 'ez',
}

/** Short names that fit several exercises but usually mean one. */
const USUAL_MEANING: Record<string, string> = {
  'chest press': 'machine-chest-press',
  'cable row': 'seated-cable-row',
  'seated row': 'seated-cable-row',
  'dumbbell row': 'db-row',
  'one arm row': 'db-row',
  'rear delt raise': 'rear-delt-fly',
  'overhead extension': 'overhead-tricep-extension',
  'split squat': 'bulgarian-split-squat',
  'leg raise': 'hanging-leg-raise',
}

/** Lowercase words with synonyms expanded and simple plurals removed ("DB Curls" → ["dumbbell", "curl"]). */
export function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/smith machine/g, 'smith')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .flatMap((w) => (WORD_SYNONYMS[w] ?? w).split(' '))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
}

/**
 * Matches a name to the library: exact words, same words in any order, a usual short name ("DB Row" → One-arm
 * Dumbbell Row), the only exercise containing all of its words, then a close spelling. Anything ambiguous stays unmatched.
 */
export function libraryMatcher(library: Exercise[]): (name: string) => Exercise | null {
  const exact = new Map<string, Exercise>()
  const sorted = new Map<string, Exercise>()
  const usual = new Map(Object.entries(USUAL_MEANING).map(([k, id]) => [nameWords(k).sort().join(''), library.find((e) => e.id === id)]))
  const wordSets = library.map((e) => ({ e, words: new Set(nameWords(e.name)) }))
  for (const e of library) {
    const words = nameWords(e.name)
    if (!exact.has(words.join(''))) exact.set(words.join(''), e)
    if (!sorted.has([...words].sort().join(''))) sorted.set([...words].sort().join(''), e)
  }
  return (name) => {
    const words = nameWords(name)
    const key = words.join('')
    if (!key) return null
    const anyOrder = [...words].sort().join('')
    const hit = exact.get(key) ?? sorted.get(anyOrder) ?? usual.get(anyOrder)
    if (hit) return hit
    if (words.length >= 2) {
      const containing = wordSets.filter((x) => words.every((w) => x.words.has(w)))
      if (containing.length === 1) return containing[0]!.e
      if (containing.length > 1) return null
    }
    const allowed = key.length >= 10 ? 2 : key.length >= 5 ? 1 : 0
    if (!allowed) return null
    let best: Exercise | null = null
    let bestDist = allowed + 1
    let tie = false
    for (const [k, e] of exact) {
      const d = distance(key, k, allowed)
      if (d < bestDist) {
        best = e
        bestDist = d
        tie = false
      } else if (d === bestDist) tie = true
    }
    return bestDist <= allowed && !tie ? best : null
  }
}

/** Levenshtein distance, giving up early once it's over `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      rowMin = Math.min(rowMin, cur[j]!)
    }
    if (rowMin > max) return max + 1
    prev = cur
  }
  return prev[b.length]!
}
