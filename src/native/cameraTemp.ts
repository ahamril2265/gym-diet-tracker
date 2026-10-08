import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './platform'

/** android/app/src/main/java/com/gymdiettracker/app/CameraTempPlugin.java */
const CameraTemp = registerPlugin<{ clear(): Promise<{ deleted: number }> }>('CameraTemp')

/**
 * Android app: deletes the full-size originals the camera leaves in the app's Pictures folder. Call it once
 * a photo has been read (the app keeps only its own compressed copy). Does nothing on the web.
 */
export async function clearCameraTemp(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await CameraTemp.clear()
  } catch {
    // Older build without the plugin: the files are still removed on the next start.
  }
}
