import { playRestDone, vibrate } from './feedback'
import { isNativeApp } from '../native/platform'
import { restTimer } from './restTimer'

/** Wires the rest timer's end to sound + vibration, app-wide (it keeps running across screens). */
export function installRestAlarm(): void {
  let visibleAt = Date.now()
  restTimer.setOnDone(() => {
    // In the Android app a rest that ended while you were away was already announced by the native
    // alarm, so don't beep again when the app comes back.
    // Off screen, Android's own alert rings instead (the WebView may not be allowed to play sound).
    if (isNativeApp() && (document.visibilityState !== 'visible' || Date.now() - visibleAt < 1500)) return
    playRestDone()
    vibrate([300, 120, 300])
  })
  // Background tabs throttle timers; catch up as soon as the app is visible again.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    visibleAt = Date.now()
    restTimer.resync()
  })
  restTimer.resync()
}
