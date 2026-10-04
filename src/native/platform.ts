/**
 * True inside the Android app (Capacitor injects `window.Capacitor` before the page loads). Checked this
 * way so the web build never downloads any native code: everything in src/native is imported lazily.
 */
export function isNativeApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return Boolean(cap?.isNativePlatform?.())
}
