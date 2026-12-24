# Gym & Diet Tracker

A personal, local-first fitness app for your phone: gym sessions, Indian-friendly food logging with barcode
and AI photo scanning, body metrics, and progress charts. It's a PWA — install it to your home screen and it
works offline. There's no account and no backend: **your data stays on your device.**

## Features

- **Today** — calories left and macros, today's session from your weekly split, streak, quick tiles
  (meal scan, weight, water), last session summary, reminders.
- **Train** — routines you build by picking exercises (or start from PPL / Upper-Lower / Full Body / Bro
  templates), weekly schedule, exercise library (60+ plus your own), live workout with rest timer, PREVIOUS
  column and prefill from last time, warm-ups, PR badges, finish summary, history.
- **Cardio** — quick log for walks, runs, rides and more (minutes, effort, optional distance and incline), minutes
  and distance for cardio inside workouts, a weekly minutes goal, and steps from Health Connect in the Android app.
- **Eat** — 7-day log with meals, ~135 common Indian foods in household portions (katori, roti, idli…),
  search with Hindi/regional names, quick add, edit any food, swipe to edit/delete, copy the previous day.
- **Camera** — barcode lookup via Open Food Facts (with a nutrition-label photo fallback) and meal photos
  recognised by Google Gemini with portion estimates and boxes on the photo.
- **Progress** — estimated 1RM charts, PRs, sets per muscle vs a 10–20 target zone, 12-week consistency
  heatmap, nutrition averages, weight trend, measurements, private progress photos with side-by-side compare.
- **Me** — profile, goal mode (bulk / cut / recomp) with auto-calculated targets, split editor, rest
  timers, units, Gemini key and AI consent, reminders, backup / restore / CSV export / delete all data,
  privacy notice and About (credits, licences).

The app is for adults (18+) and is a general-wellness tool, not a medical device.

## Quick start

Requirements: **Node.js 22.12+** and npm.

```bash
npm install
npm run dev        # https://localhost:5173 and your LAN address (for phone testing)
npm run dev:http   # http://localhost:5174 — plain http, quickest on the computer
```

## Test on your phone (same Wi-Fi)

1. Run `npm run dev`. Vite prints a `Network:` URL, e.g. `https://192.168.1.45:5173/`.
2. Open it on the phone. The certificate is self-signed, so accept the warning once:
   **Android Chrome** → *Advanced → Proceed*; **iPhone Safari** → *Show Details → visit this website*.
3. Allow camera access when you open a scanner (the camera needs HTTPS, which is why dev uses it).
4. If the phone can't connect, allow Node.js on **Private networks** in Windows Firewall.

Browsers won't install the app or register its offline service worker on a self-signed certificate. To test
installing and offline mode, deploy it (below) or run `npm run build && npm run preview` and open
`http://localhost:4173` on the computer.

## Free Gemini API key (for meal photos and nutrition labels)

1. Go to **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)** and sign in with a Google account.
2. Click **Create API key** and copy it (it starts with `AIza…`).
3. In the app: **Me → AI food scan** → paste → **Test key**.

The key is stored only in this device's IndexedDB, sent only to Google when you scan, and never included in
backups. The free tier is rate-limited; if you hit the limit the app tells you — wait a minute and retry.
The model name lives in one place: `GEMINI_MODEL` in `src/lib/ai/config.ts` (currently `gemini-3.8-flash`).

## Deploy for free

The app is static files (`npm run build` → `dist/`). Both hosts below give you free HTTPS, which the camera
and installing need. Configs are included: `vercel.json` and `netlify.toml` (SPA routing, caching and
security headers, including a Content-Security-Policy that only allows Google and Open Food Facts).

### Vercel

1. Push this folder to a GitHub repository.
2. On [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo. Vercel detects Vite;
   `vercel.json` sets the build (`npm run build`) and output (`dist`). Click **Deploy**.
3. Or from the terminal: `npx vercel` (preview) then `npx vercel --prod`.

### Netlify

1. Push to GitHub, then on [netlify.com](https://netlify.com) → **Add new site → Import an existing project**
   → pick the repo. `netlify.toml` supplies the build command and publish directory. Deploy.
2. Or without Git: `npm run build`, then drag the `dist` folder onto
   [app.netlify.com/drop](https://app.netlify.com/drop) — or `npx netlify deploy --prod --dir dist`.

## Android app (reminders and workout clock with the app closed)

A web app stops when you leave it, so the repo also builds a real Android app (Capacitor) from the same
code. It adds what the browser can't do:

- **Reminders fire with the app closed** (and after a reboot). Android schedules them; logging a weigh-in,
  workout or your water goal cancels that day's reminder.
- **Live workout notification**: a ticking workout clock, or a rest countdown with **+15 s** and **Skip rest**
  buttons, on the lock screen and in the notification shade. Tap it to jump back to the workout.
- **Rest-over alarm** with sound and vibration even when the phone is locked or the app was closed.
- **Alarms & reminders permission:** Android 14+ turns it off by default. Without it Android delivers
  alarms late when the phone is locked (a rest alert ~1 minute late in testing; reminders can be later),
  and the notification shows "Rest ends at 6:42:30 PM" instead of a countdown. The rest timer card and
  Me → Reminders offer a one-tap **Allow on-time alerts**; with it, alerts arrive on time.
- Screen stays on during a workout; the hardware back button closes sheets, then goes back.

Battery: nothing runs in the background. Android draws the ticking clock itself and the rest alarm is a
single scheduled wake-up. Android's cloud backup is turned off for the app (health data stays on the phone).

### Build it

1. Install **[Android Studio](https://developer.android.com/studio)** (it includes the Android SDK and the
   Java 21 runtime the build needs).
2. `npm run android:sync` — builds the web app and copies it into `android/`.
3. `npm run android:open` — opens the project in Android Studio. Plug in your phone with USB debugging on
   (Settings → About phone → tap *Build number* 7 times → Developer options → USB debugging) and press **Run**.
4. For an installable file: Android Studio → *Build → Generate Signed App Bundle / APK*. Keep the keystore
   safe; Play Store updates must be signed with the same key.

### Release build (Google Play)

1. Bump `version` in `package.json` (e.g. `1.0.1`). Android's `versionName` and `versionCode`
   (`major*10000 + minor*100 + patch`, which Play requires to increase) are derived from it.
2. `npm run android:sync`, then in `android/`:
   `./gradlew bundleRelease` → `app/build/outputs/bundle/release/app-release.aab` (upload this to Play).
   `./gradlew assembleRelease` gives a signed APK for installing on your own phone.
   Release builds are shrunk with R8 (about half the size; tested). `-Pgdt.r8=false` turns it off.
3. Signing uses the **upload key** in `%USERPROFILE%\.gym-diet-signing\` via the git-ignored
   `android/keystore.properties`. **Back up that folder** (it also has a README); never commit it. Enrol in
   *Play App Signing* when you create the app, so Google holds the real app-signing key and a lost upload
   key can be reset.
4. Run Gradle with Android Studio's JDK, e.g. `JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"`.

`./gradlew assembleR8test` builds a shrunk copy ("Gym and Diet R8 test", id `…app.r8test`) that installs
next to your normal app, for checking R8 on a phone without touching your data.

After changing web code, run `npm run android:sync` again. After changing `public/logo.svg`, run
`npm run android:assets`. The app id is `com.gymdiettracker.app` (in `capacitor.config.ts`); it can't
change once the app is on Google Play.

## Install to your home screen

- **Android (Chrome):** open your deployed URL → menu ⋮ → **Install app** (or the install banner).
- **iPhone (Safari):** open the URL → **Share** → **Add to Home Screen**. (iOS 16.4+ is needed for
  notifications, and only for the installed app.)

The app then opens full-screen and works offline. When a new version is deployed you'll see
**"A new version is ready — Reload"**; it never reloads on its own, so a live workout isn't interrupted.

## Using it — the short version

- **Onboarding:** profile → goal → split template (or none). Change everything later in **Me**.
- **Routines:** Train → **Create routine** → tick exercises (numbered in tap order) → sets × reps → pick
  weekdays → **Save** or **Save & start now**. Routines are the days of your weekly split.
- **Workout:** ticking a set starts the rest timer (±15 s; beep + vibration at 0; screen kept awake).
  PREVIOUS shows the same set last time; weights are prefilled. Tap a set number for warm-up / delete.
- **Food:** Eat → **+** on a meal → search → pick a serving and amount → add (stays open for more items).
  Swipe an entry left to edit or delete (with Undo).
- **Barcode:** Eat → barcode icon → scan or type the number. Unknown product? **Snap the nutrition label**.
- **Meal photo:** Eat → camera button (or Today → Scan) → take/pick a photo → adjust quantities → add.
- **Reminders:** Me → Reminders → switch on workout / weigh-in / water and set times → allow notifications.
- **Backups:** Me → Your data → **Download backup** (or **Share…** to Drive/WhatsApp) every couple of
  weeks. **Restore from backup…** previews the file and lets you replace or merge.

## Privacy — what leaves your phone

Only two things, and only when you use those features:

- **Meal and label photos** → Google Gemini (with your key), only after the user agrees in a one-time
  consent sheet (withdraw any time in Me → AI food scan).
- **Barcodes** → Open Food Facts (with an `X-User-Agent: GymDietTracker/0.1` header). Pack photos load
  from Open Food Facts' image server.

Everything else — workouts, food log, weight, measurements, progress photos, your key — stays in this
browser's IndexedDB. Clearing the site's data or uninstalling deletes it, so keep a backup. **Me → Your data
→ Protect storage from clean-up** asks the browser not to evict the data (installed apps usually get this).

The full privacy notice is in the app (Me → Privacy notice) and at **`/privacy`** on your deployed site;
that URL is the one to give app stores. **Me → Your data → Delete all my data** erases everything on the
device. If you change what data the app sends anywhere, update `src/features/legal/PrivacyNotice.tsx` and
`PRIVACY_UPDATED` in `src/lib/appInfo.ts` in the same change.

## Before you publish

1. **Set a contact email** for privacy requests and grievances (shown in the privacy notice and About).
   Add `VITE_CONTACT_EMAIL=you@example.com` to `.env.production`, or as an environment variable in your
   Vercel / Netlify project settings, then rebuild. `npm run build` warns while it's missing.
2. **Accept your host's data processing addendum** (Vercel or Netlify account settings). It covers the
   server logs every website creates.
3. **App-store listings** (if you wrap the app): privacy policy URL = `https://<your-site>/privacy`; rating
   18+; target audience adults; the description must include *"Not a medical device. It doesn't diagnose,
   treat, cure or prevent any medical condition."*
4. **Launching outside India, the US and the other ready regions?** Check the *Global Release Compliance
   Guide* doc for local registrations (e.g. Turkey VERBIS, Indonesia PSE) before listing there.

## How the numbers work

| What | How |
| --- | --- |
| Calorie target | Mifflin-St Jeor BMR (`10·kg + 6.25·cm − 5·age + 5` male / `− 161` female) × activity (1.2 / 1.375 / 1.55 / 1.725 / 1.9); Bulk +300, Cut −500, Recomp ±0; rounded to 10 kcal |
| Macros | Protein 2.0 g/kg (2.2 on a cut), fat 0.9 g/kg, carbs = the remaining calories. Editable, with "reset to calculated" |
| Estimated 1RM | Epley `kg × (1 + reps/30)`, warm-ups excluded |
| PR | A ticked working set that beats your best e1RM, or lifts more than ever for that many reps (or more). An exercise's first session only sets the baseline |
| Volume | Σ kg × reps over ticked working sets |
| 1RM gain (12 wk) | Best e1RM in the last 2 weeks vs best in the first 2 weeks of the window |
| Weight trend | 7-day moving average: mean of the weigh-ins in the 7 calendar days ending that day |
| Streak | Consecutive days you trained or your split scheduled rest, counted from your first workout; today doesn't break it until it's over |
| Nutrition averages | Over *complete* logged days (today excluded); a day is on target at ±10 % kcal and ≥ 90 % protein |
| Food values | ~135 foods per 100 g as eaten, approximate (IFCT 2017 / NIN reference values + typical home recipes); every food is editable |

## Development

| Script | What it does |
| --- | --- |
| `npm run dev` / `npm run dev:http` | Dev server (HTTPS on LAN / plain http on localhost) |
| `npm test` | Vitest unit tests (calculations, database actions, parsing, backups) |
| `npm run typecheck` | TypeScript strict check |
| `npm run build` | Type-check + production build with service worker and icons |
| `npm run preview` | Serve the production build on http://localhost:4173 |
| `npm run android:sync` / `android:open` | Build and copy into the Android project / open it in Android Studio |
| `npm run android:assets` | Regenerate Android icons and splash from `public/logo.svg` |

**Stack:** Vite 8, React 18, TypeScript (strict), Tailwind CSS 3.4, React Router 7, Dexie (IndexedDB),
Recharts, vite-plugin-pwa (Workbox), @zxing/browser (barcode fallback), @google/genai, Vitest.
React Router 7 is used because v8 requires React 19.

```
src/
  app/          router, layouts, tab bar, error boundaries, update prompt, global notices
  components/   shared UI (Button, BottomSheet, Ring, charts/ChartCard, Segmented, Switch, …)
  db/           Dexie schema + types, actions (food, workouts, splits, body, backup), seed data
  features/     one folder per area: today, train, workout, exercises, eat, scan, progress, body, me
  hooks/        live-query hooks, camera, online status, timers
  lib/          calc/ (pure maths + tests), ai/ (Gemini), off.ts, barcode.ts, scanner.ts, reminders…
  theme/        colour tokens shared by Tailwind and the charts
```

Design tokens (the "Ember" palette) live in `src/theme/colors.ts`; fonts are bundled via
`@fontsource` so they work offline. PWA icons are generated at build time from `public/logo.svg`.

**Performance notes:** screens are lazy-loaded; the Gemini SDK and ZXing (~850 KB together) are kept out of
the install-time cache and cached on first use; the offline precache is ~1.1 MB.

**Battery, CPU and storage:** nothing runs in the background except one timer for the next reminder (none
at all when reminders are off). Clocks re-render once a second and only their own text, and pause while
the app is hidden. The camera runs at 720p, stops when the scanner closes or the app is hidden, and
barcode frames are sampled 5–7 times a second. Animations are transform/opacity only (GPU-composited) and
respect *reduce motion*. Charts don't animate. Progress photos are stored at ≤ 1280 px (~150–250 KB) with a
~15 KB thumbnail for the grid, and cached Open Food Facts pack images are capped at 120 for 60 days.

## Known limitations

- **Reminders (web version)** fire while the app is open or recently used. Web apps can't schedule alarms
  while fully closed without a push server, so missed reminders appear as banners on Today when you next
  open the app. The Android app has no such limit. If the Android app isn't opened for 14 days, its
  scheduled reminders run out until it's opened again.
- **iPhone app**: not built yet (needs a Mac with Xcode); iPhone users use the web version.
- **Rest timer** beeps at zero only while the app is in the foreground (the screen is kept awake during a
  workout). iPhones don't support vibration, and the beep is silent with the ringer switch off.
- **Barcode torch** works only where the browser exposes it (mostly Android Chrome).
- **AI estimates** can be off — low-confidence items are marked *Check this*. Built-in food values are
  approximate.
