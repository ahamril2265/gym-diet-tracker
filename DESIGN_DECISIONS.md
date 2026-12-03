# Design Decisions — Gym & Diet Tracker

A local-first fitness app for gym sessions, food logging (barcode and AI photo scanning), body metrics and progress charts. It works offline with no account or server, and ships as both an installable web app and an Android app from one codebase.

## Stack

Vite 8 · React 18 · TypeScript (strict) · Tailwind 3.4 · React Router 7 · Dexie (IndexedDB) · Recharts · vite-plugin-pwa (Workbox) · Capacitor 8 · Health Connect · ZXing · Google Gemini · Vitest

## Decisions

| Decision | Chosen over | Why | Trade-off |
| --- | --- | --- | --- |
| Local-first, no backend | Firebase, Supabase, a custom server | Health and diet data stays on the device. No accounts, no hosting cost, nothing central to breach, and it works offline in the gym. | No cross-device sync; data depends on backups. |
| Dexie over IndexedDB | `localStorage`, raw IndexedDB | Indexed queries, schema versioning and live React hooks. `localStorage` is small, synchronous and string-only. | Browser storage can be cleared by the user or OS. |
| Backup, restore (replace or merge) and CSV export | Cloud sync | Covers device loss without a server. | Users must back up. |
| PWA with Workbox offline caching | Native-only app | One codebase, installs from a link, works offline. | Web apps can't run reliable background timers. |
| Capacitor Android build | React Native, Kotlin | Reuses the React code and adds what the web can't do: background rest-timer alarms, reminders, a live workout notification and Health Connect. Android cloud backup is disabled so health data stays on the device. | Native features need plugins. |
| Gemini with the user's own API key, stored only on the device | A shared key behind a server | No server needed. The key is never included in backups, and photos are sent only after one-time consent. | Users need their own key; free-tier rate limits. |
| Native barcode detection with ZXing fallback, loaded on first use | ZXing everywhere | Uses the platform detector where available and keeps the initial bundle small. | Two code paths. |
| TypeScript strict mode | Plain JavaScript | Type errors are caught before runtime. | — |
| Vitest with fake-indexeddb | No automated tests | Calculations, database actions, parsing and backups are tested without a browser. | — |

## Performance

Offline precache is about 1.1 MB. The Gemini SDK and ZXing (about 850 KB combined) are excluded from it and cached on first use. Screens are lazy-loaded.

## Next steps

- Optional end-to-end encrypted sync for multi-device use.
- Automatic backup reminders.
