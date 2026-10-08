/*
 * Screens the Android app may be opened on from outside the web app (a tapped notification). The app's
 * launcher screen can be started by any other app with any extras, so only these exact paths are honoured.
 */
const ALLOWED = [/^\/$/, /^\/workout\/[A-Za-z0-9-]{1,64}$/, /^\/progress\/body$/, /^\/eat$/, /^\/me$/]

export function safeRoute(route: unknown): string | null {
  return typeof route === 'string' && ALLOWED.some((re) => re.test(route)) ? route : null
}
