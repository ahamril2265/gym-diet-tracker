import { App } from '@capacitor/app'
import { router } from '../app/router'
import { syncHomeWidget } from './homeWidget'
import { listenForReminderTaps } from './reminders'
import { safeRoute } from './routes'
import { syncSounds } from './sounds'
import { syncSystemBars } from './systemBars'
import { startWorkoutClock } from './workoutClock'
import { WorkoutClock } from './workoutClockPlugin'

/** Android app start-up: notification clock, reminder taps, deep links from notifications, back button. */
export function startNativeApp() {
  syncSounds()
  syncSystemBars()
  syncHomeWidget()
  startWorkoutClock()
  listenForReminderTaps()

  // A tapped workout notification opens the workout screen (cold start, or app already running).
  const open = (route: unknown) => {
    const safe = safeRoute(route)
    if (safe) void router.navigate(safe)
  }
  void WorkoutClock.consumeRoute().then(({ route }) => open(route))
  void WorkoutClock.addListener('openRoute', ({ route }) => open(route))

  // Hardware back: close an open sheet first, then go back, and at the root just leave the app running
  // in the background (it never quits mid-workout).
  void App.addListener('backButton', ({ canGoBack }) => {
    const sheet = document.querySelector('dialog[open]')
    if (sheet) sheet.dispatchEvent(new Event('cancel', { cancelable: true }))
    else if (canGoBack && window.location.pathname !== '/') window.history.back()
    else void App.minimizeApp()
  })
}
