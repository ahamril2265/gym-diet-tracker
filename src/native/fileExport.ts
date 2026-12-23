import { registerPlugin } from '@capacitor/core'
import { downloadBlob, toBase64 } from '../lib/download'
import { isNativeApp } from './platform'

interface FileExportPlugin {
  begin(o: { name: string }): Promise<void>
  append(o: { name: string; base64: string }): Promise<void>
  save(o: { name: string; mime: string; size: number }): Promise<{ saved: boolean; name?: string }>
  share(o: { name: string; mime: string; size: number }): Promise<void>
  discardCopy(): Promise<void>
}

/** android/app/src/main/java/com/gymdiettracker/app/FileExportPlugin.java */
const FileExport = registerPlugin<FileExportPlugin>('FileExport')

/** Small enough to pass to Android in one message. */
const CHUNK = 1024 * 1024

async function handOver(file: File) {
  const { name } = file
  await FileExport.begin({ name })
  for (let at = 0; at < file.size; at += CHUNK) await FileExport.append({ name, base64: await toBase64(file.slice(at, at + CHUNK)) })
  return { name, mime: file.type.split(';')[0] || 'application/octet-stream', size: file.size }
}

/**
 * Saves a file where the user chooses: Android's save screen in the app (a WebView ignores web downloads), a normal
 * download in browsers. Returns the name it was saved under, or `null` if they backed out. Throws if it wasn't written.
 */
export async function saveFile(file: File): Promise<string | null> {
  if (!isNativeApp()) {
    downloadBlob(file, file.name)
    return file.name
  }
  const r = await FileExport.save(await handOver(file))
  return r.saved ? (r.name ?? file.name) : null
}

/** Opens the share sheet. Throws an `AbortError` in browsers when the user backs out; Android doesn't tell. */
export async function shareFile(file: File, title: string): Promise<void> {
  if (isNativeApp()) await FileExport.share(await handOver(file))
  else await navigator.share({ files: [file], title })
}

/** Removes the private copy kept while sharing. */
export async function discardExport(): Promise<void> {
  if (isNativeApp()) await FileExport.discardCopy().catch(() => {}) // also emptied on every start
}
