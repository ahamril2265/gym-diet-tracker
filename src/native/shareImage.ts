import { registerPlugin } from '@capacitor/core'
import { canShareFile, downloadBlob, toBase64 } from '../lib/download'
import { isNativeApp } from './platform'

/** android/app/src/main/java/com/gymdiettracker/app/ShareImagePlugin.java */
const ShareImage = registerPlugin<{ share(o: { base64: string; text?: string; title?: string }): Promise<void> }>('ShareImage')

export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * Shares a PNG the user asked to share: Android's share sheet in the app, the system share sheet in browsers
 * that can share files, otherwise a download. Nothing is sent anywhere by the app itself.
 */
export async function shareImage(blob: Blob, filename: string, text: string, title = 'Share achievement'): Promise<ShareResult> {
  if (isNativeApp()) {
    await ShareImage.share({ base64: await toBase64(blob), text, title })
    return 'shared'
  }
  const file = new File([blob], filename, { type: 'image/png' })
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], text })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      throw e
    }
  }
  downloadBlob(blob, filename)
  return 'downloaded'
}
