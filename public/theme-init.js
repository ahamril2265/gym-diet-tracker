/* Sets the saved theme before the first paint, so the app doesn't flash in another one. Same rule as resolveTheme()
   in src/theme/theme.ts (theme.test.ts checks they agree). A file, because the web server's policy forbids inline scripts. */
try {
  var pref = JSON.parse(localStorage.getItem('gdt.theme'))
  if (pref) {
    var light = window.matchMedia('(prefers-color-scheme: light)').matches
    document.documentElement.dataset.theme = pref.matchPhone ? (light ? 'daylight' : pref.dark) : pref.id
  }
} catch (e) {
  /* The app sets it a moment later. */
}
