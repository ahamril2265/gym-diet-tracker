import { useEffect } from 'react'
import { isNativeApp } from '../native/platform'
import { renderTone, type ToneId } from './tones'

/*
 * Sound, vibration and screen wake lock. All optional browser features: every call is guarded and
 * silently does nothing where unsupported (e.g. no vibration on iOS).
 */

let audio: AudioContext | null = null

/** Browsers only allow audio after a user gesture; call this from a tap (e.g. ticking a set). */
export function unlockAudio(): void {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    audio = null
  }
}

const buffers = new Map<ToneId, AudioBuffer>()
let playing: AudioBufferSourceNode | null = null

/** Plays one of the app's tones once. `volume` is 0–1. Does nothing if the browser hasn't allowed sound yet. */
export async function playTone(id: ToneId, volume: number): Promise<void> {
  const ctx = audio
  if (!ctx) return
  // Right after unlocking, the context takes a moment to start (and never does without a tap).
  if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))])
  if ((ctx.state as AudioContextState) !== 'running') return
  let buffer = buffers.get(id)
  if (!buffer) {
    const samples = renderTone(id, ctx.sampleRate)
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.copyToChannel(samples, 0)
    buffers.set(id, buffer)
  }
  stopTone()
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = buffer
  gain.gain.value = volume
  source.connect(gain).connect(ctx.destination)
  source.start()
  playing = source
}

export function stopTone(): void {
  try {
    playing?.stop()
  } catch {
    // Already ended.
  }
  playing = null
}

export function vibrate(pattern: number | number[]): void {
  try {
    // Chrome blocks (and logs an error for) vibration before the user has tapped the page.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
    navigator.vibrate?.(pattern)
  } catch {
    // Not supported (iOS) or blocked.
  }
}

/** Light tick for confirmations (set ticked, barcode found). */
export const haptic = () => vibrate(12)

/** Keeps the screen on while `active` so the rest timer can sound. Re-acquired after tab switches. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    if (isNativeApp()) {
      // Android app: the WebView has no Wake Lock API, so the native side keeps the screen on.
      const native = import('../native/workoutClock')
      void native.then((m) => m.setKeepAwake(true))
      return () => void native.then((m) => m.setKeepAwake(false))
    }
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen')
        if (cancelled) void lock?.release()
      } catch {
        // Denied (battery saver) — fine, the timer still works while the screen is on.
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}
