/** Set from package.json by vite.config.ts. */
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** Contact address shown in the privacy notice and About screen (set in .env.production or the host's settings). */
  readonly VITE_CONTACT_EMAIL?: string
}
