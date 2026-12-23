import { LocalNotifications } from '@capacitor/local-notifications'
import { liveQuery } from 'dexie'
import { db } from '../db/db'
import { getActiveWorkout } from '../db/workouts'
import { pairTurn, pairWith, progressOf } from '../lib/calc/superset'
import { restTimer } from '../lib/restTimer'
import { WorkoutClock } from './workoutClockPlugin'

/*
 * Mirrors the live workout into Android's notification shade: a ticking workout clock, or a rest
 * countdown with +15 s / Skip buttons, plus an alarm when rest ends — all of which keep working with the
 * app closed. Android draws the ticking itself, so this only talks to the native side when something
 * actually changes (a set ticked, rest started or adjusted, the workout finished).
 */

interface WorkoutInfo {
  id: string
  name: string
  startedAt: number
  nextLabel: string | null
}

/** The active workout plus a label for the next unticked set, e.g. "Bench Press · set 3 of 4". */
async function readWorkout(): Promise<WorkoutInfo | null> {
  const w = await getActiveWorkout()
  if (!w) return null
  const sets = await db.sets.where('workoutId').equals(w.id).toArray()
  let nextLabel: string | null = null
  const setsOf = (exId: string) => sets.filter((s) => s.exerciseId === exId).sort((a, b) => a.order - b.order)
  let next = w.exerciseOrder.find((exId) => setsOf(exId).some((s) => !s.done))
  const pair = next && pairWith(w.pairs, next)
  if (next && pair && !setsOf(next).some((s) => s.isWarmup && !s.done)) {
    const turn = pairTurn(progressOf(setsOf(pair[0])), progressOf(setsOf(pair[1])))
    if (turn !== null) next = pair[turn]
  }
  if (next) {
    const list = setsOf(next)
    const name = (await db.exercises.get(next))?.name ?? 'Next exercise'
    nextLabel = `${name} · set ${list.findIndex((s) => !s.done) + 1} of ${list.length}`
  }
  return { id: w.id, name: w.name, startedAt: w.startedAt, nextLabel }
}

let workout: WorkoutInfo | null = null
let lastSent = ''
let askedPermission = false
/** End of the rest the notification was last told about, so its answers about an earlier one can be ignored. */
let shownRestEnd: number | null = null

async function push() {
  const rest = restTimer.get()
  const resting = workout && rest && rest.workoutId === workout.id && !rest.done && rest.endAt > Date.now()
  const payload = workout
    ? {
        workoutId: workout.id,
        title: workout.name,
        startedAt: Math.round(workout.startedAt),
        restEndAt: resting ? Math.round(rest.endAt) : null,
        restTotalMs: resting ? Math.round(rest.totalMs) : 0,
        nextLabel: workout.nextLabel,
      }
    : null
  const key = JSON.stringify(payload)
  if (key === lastSent) return
  lastSent = key
  try {
    if (!payload) return await WorkoutClock.hide()
    // Android 13+ needs permission to show notifications; ask once, the first time a workout runs.
    if (!askedPermission) {
      askedPermission = true
      const p = await LocalNotifications.checkPermissions()
      if (p.display !== 'granted' && p.display !== 'denied') await LocalNotifications.requestPermissions()
    }
    await WorkoutClock.show(payload)
    shownRestEnd = payload.restEndAt
  } catch (e) {
    lastSent = '' // retry on the next change
    console.warn('Workout notification failed', e)
  }
}

/** Applies a rest change made from the notification (+15 s, Skip, or the alarm) to the in-app timer. */
function adopt(restEndAt: number | null | undefined) {
  const rest = restTimer.get()
  if (!rest || rest.done || !workout || rest.workoutId !== workout.id) return
  const now = Date.now()
  if (!restEndAt) {
    // Rest ended in the notification. If the app is on screen and the time is up anyway, let the in-app
    // timer fire as usual (beep); otherwise (Skip, or ended while away) close it quietly.
    if (document.visibilityState === 'visible' && rest.endAt <= now + 1000) return
    restTimer.stop()
  } else if (Math.abs(restEndAt - rest.endAt) > 500) {
    restTimer.adjust((restEndAt - rest.endAt) / 1000, now)
  }
}

async function reconcile() {
  const asked = restTimer.get()
  try {
    const s = await WorkoutClock.getState()
    // A rest started or changed here since isn't known there yet: its answer would cancel the new rest.
    const rest = restTimer.get()
    if (rest !== asked || (rest && Math.round(rest.endAt) !== shownRestEnd)) return
    if (s.active) adopt(s.restEndAt ?? null)
  } catch {
    // Plugin unavailable: nothing to reconcile.
  }
}

let started = false

export function startWorkoutClock() {
  if (started) return
  started = true
  // A rest kept from before a restart was shown back then.
  const kept = restTimer.get()
  shownRestEnd = kept && Math.round(kept.endAt)
  void WorkoutClock.addListener('restChanged', (e) => adopt(e.restEndAt ?? null))
  liveQuery(readWorkout).subscribe({
    next: (w) => {
      workout = w
      void reconcile().then(push)
    },
    error: () => {},
  })
  restTimer.subscribe(() => void push())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void reconcile()
  })
}

export async function setKeepAwake(on: boolean) {
  try {
    await WorkoutClock.setKeepAwake({ on })
  } catch {
    // Not critical.
  }
}
