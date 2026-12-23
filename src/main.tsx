import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/big-shoulders-display/latin-800'
import '@fontsource-variable/manrope/wght.css'
import './index.css'
import { liveQuery } from 'dexie'
import { App } from './app/App'
import { db } from './db/db'
import { initDb } from './db/init'
import { installRestAlarm } from './lib/restAlarm'
import { startReminderEngine } from './lib/reminderEngine'
import { isNativeApp } from './native/platform'
import { applyTheme, followPhoneTheme } from './theme/theme'

const root = createRoot(document.getElementById('root')!)
installRestAlarm()

initDb(db)
  .then((settings) => {
    applyTheme(settings.theme)
    followPhoneTheme()
    // Also after restoring a backup or erasing everything.
    liveQuery(() => db.settings.get('app')).subscribe((s) => s?.theme && applyTheme(s.theme))
    startReminderEngine()
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    // Android app only: live workout notification, native reminders, back button (never loaded on the web).
    if (isNativeApp()) void import('./native/init').then((m) => m.startNativeApp())
  })
  .catch((error: unknown) => {
    // IndexedDB can be unavailable (e.g. some private-browsing modes). Show a plain message.
    console.error(error)
    root.render(
      <div className="mx-auto max-w-app p-6 pt-16">
        <h1 className="h-display text-4xl">Storage unavailable</h1>
        <p className="mt-3 text-muted">
          This app keeps all your data on this device using browser storage, which isn't available right now. If
          you're in a private/incognito window, open the app in a normal window.
        </p>
      </div>,
    )
  })
