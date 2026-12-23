import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { router } from '../app/router'
import { isLightTheme } from '../theme/palettes'
import { currentTheme, onThemeChange } from '../theme/theme'

/** Keeps the clock and icons at the top readable: dark on Daylight, light on the dark themes and over the camera. */
export function syncSystemBars() {
  let last = ''
  const update = () => {
    const dark = !isLightTheme(currentTheme()) || router.state.location.pathname.startsWith('/scan')
    const style = dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light
    if (style === last) return
    last = style
    void SystemBars.setStyle({ style }).catch(() => undefined)
  }
  onThemeChange(update)
  router.subscribe(update)
  update()
}
