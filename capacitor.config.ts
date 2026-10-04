import type { CapacitorConfig } from '@capacitor/cli'

/*
 * Android app wrapper (Capacitor). The web build in dist/ is bundled into the APK, so the app works fully
 * offline and the native side adds what a web app can't do: reminders that fire with the app closed and
 * a live workout clock / rest countdown in the notification shade (see android/.../WorkoutClockPlugin).
 * The appId is permanent once the app is on Google Play.
 */
const config: CapacitorConfig = {
  appId: 'com.gymdiettracker.app',
  appName: 'Gym & Diet',
  webDir: 'dist',
  android: {
    // Matches the app's background so there's no white flash while the WebView starts.
    backgroundColor: '#0F0B09',
  },
  plugins: {
    SystemBars: { style: 'DARK', insetsHandling: 'css' },
    LocalNotifications: { smallIcon: 'ic_stat_flame', iconColor: '#FFB627' },
  },
}

export default config
