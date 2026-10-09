import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraError = 'denied' | 'no-camera' | 'in-use' | 'insecure' | 'unsupported' | 'unknown'

export const CAMERA_ERROR_TEXT: Record<CameraError, string> = {
  denied: 'Camera permission was denied. Allow camera access for this site in your browser settings, or pick a photo instead.',
  'no-camera': 'No camera was found on this device. You can pick a photo instead.',
  'in-use': 'The camera is being used by another app. Close it and try again.',
  insecure: 'The camera needs a secure (https) connection. Open the app over https.',
  unsupported: 'This browser can’t use the camera. You can pick a photo instead.',
  unknown: 'The camera couldn’t start. Try again, or pick a photo instead.',
}

function classify(e: unknown): CameraError {
  const name = (e as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'no-camera'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'in-use'
  return 'unknown'
}

/** Image Capture extras that Chrome/Android exposes but TypeScript's DOM types don't (yet). */
type Caps = MediaTrackCapabilities & { torch?: boolean; focusMode?: string[]; zoom?: { min: number; max: number; step?: number } }
type ExtraConstraints = MediaTrackConstraintSet & { torch?: boolean; focusMode?: string; zoom?: number; pointsOfInterest?: { x: number; y: number }[] }

const capsOf = (t: MediaStreamTrack | undefined): Caps => (t?.getCapabilities?.() ?? {}) as Caps
const apply = (t: MediaStreamTrack, c: ExtraConstraints) => t.applyConstraints({ advanced: [c] })

/**
 * Autofocus is known only where the browser reports focus modes (Chrome on Android). `null` = unknown
 * (e.g. iOS Safari, which autofocuses anyway), so we leave those cameras alone.
 */
function hasAutofocus(t: MediaStreamTrack | undefined): boolean | null {
  const modes = capsOf(t).focusMode
  return modes ? modes.includes('continuous') : null
}

/** The back camera that autofocused last time, so phones with several lenses open the right one at once. */
const SAVED_CAMERA = 'gdt.camera.back'
const readSaved = () => {
  try {
    return localStorage.getItem(SAVED_CAMERA)
  } catch {
    return null
  }
}
const save = (id: string | undefined) => {
  try {
    if (id) localStorage.setItem(SAVED_CAMERA, id)
  } catch {
    // Not critical: we'd just search again next time.
  }
}

// 720p is plenty: photos are scaled to 1024 px before sending, and barcodes decode faster from smaller
// frames. A higher resolution would only cost battery and heat.
const SIZE = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } }

function open(deviceId?: string | null) {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: deviceId ? { deviceId: { exact: deviceId }, ...SIZE } : { facingMode: { ideal: 'environment' }, ...SIZE },
  })
}

/**
 * Many phones hand the browser a back lens without autofocus (often the ultra-wide), which makes close-ups
 * like barcodes and labels blurry. If that happens, try the other back cameras and keep the first one that
 * can autofocus.
 */
async function openFocusableBackCamera(isCancelled: () => boolean): Promise<MediaStream> {
  let stream: MediaStream
  try {
    stream = await open(readSaved())
  } catch {
    stream = await open()
  }
  const track = stream.getVideoTracks()[0]
  if (hasAutofocus(track) !== false) return stream

  const current = track?.getSettings().deviceId
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === 'videoinput' && d.deviceId !== current && !/front|user|selfie/i.test(d.label),
  )
  for (const d of devices.slice(0, 4)) {
    if (isCancelled()) break
    let candidate: MediaStream
    try {
      // Android won't open two cameras at once.
      stream.getTracks().forEach((t) => t.stop())
      candidate = await open(d.deviceId)
    } catch {
      continue
    }
    if (hasAutofocus(candidate.getVideoTracks()[0])) {
      save(d.deviceId)
      return candidate
    }
    candidate.getTracks().forEach((t) => t.stop())
  }
  // None could autofocus: go back to the default camera.
  return open()
}

export interface CameraOptions {
  /** Starting zoom where the camera supports it (e.g. 2 for barcodes, so the phone can stay far enough back to focus). */
  zoom?: number
}

/**
 * Rear camera stream attached to a <video>, with continuous autofocus, tap-to-focus, zoom and torch where
 * the device supports them. Stops when `active` is false or the page is hidden (saves battery, frees the
 * camera for other apps) and restarts when visible again.
 */
export function useCamera(active: boolean, options: CameraOptions = {}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const refocusTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [status, setStatus] = useState<'idle' | 'starting' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<CameraError | null>(null)
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null)
  const [zoom, setZoomState] = useState(1)
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  const wantZoom = options.zoom ?? 1

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!active || !visible) return
    let cancelled = false
    const start = async () => {
      if (!window.isSecureContext) {
        setStatus('error')
        setError('insecure')
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setError('unsupported')
        return
      }
      setStatus('starting')
      try {
        const stream = await openFocusableBackCamera(() => cancelled)
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const track = stream.getVideoTracks()[0]
        const caps = capsOf(track)
        if (track && caps.focusMode?.includes('continuous')) await apply(track, { focusMode: 'continuous' }).catch(() => {})
        let z = 1
        if (track && caps.zoom && caps.zoom.max > caps.zoom.min) {
          z = Math.min(Math.max(wantZoom, caps.zoom.min), caps.zoom.max)
          await apply(track, { zoom: z }).catch(() => {})
          setZoomRange({ min: caps.zoom.min, max: caps.zoom.max })
        } else {
          setZoomRange(null)
        }
        setZoomState(z)
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }
        setTorchSupported(Boolean(caps.torch))
        setTorchOn(false)
        setError(null)
        setStatus('ready')
      } catch (e) {
        if (cancelled) return
        setStatus('error')
        setError(classify(e))
      }
    }
    void start()
    return () => {
      cancelled = true
      clearTimeout(refocusTimer.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
      setTorchOn(false)
      setStatus('idle')
    }
  }, [active, visible, wantZoom])

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    const next = !torchOn
    try {
      await apply(track, { torch: next })
      setTorchOn(next)
    } catch {
      setTorchSupported(false)
    }
  }, [torchOn])

  const setZoom = useCallback(async (z: number) => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await apply(track, { zoom: z })
      setZoomState(z)
    } catch {
      setZoomRange(null)
    }
  }, [])

  /**
   * Focus on a point of the frame (x, y in 0–1 of the video image). Where single-shot focus exists we use
   * it and return to continuous autofocus a moment later; otherwise re-arming continuous focus with the point
   * still makes most phones refocus.
   */
  const focusAt = useCallback(async (x: number, y: number) => {
    const track = streamRef.current?.getVideoTracks()[0]
    const modes = capsOf(track).focusMode ?? []
    if (!track || modes.length === 0) return
    const point = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }
    const mode = modes.includes('single-shot') ? 'single-shot' : 'continuous'
    try {
      await apply(track, { focusMode: mode, pointsOfInterest: [point] })
    } catch {
      // Some cameras reject points of interest: just retrigger autofocus.
      await apply(track, { focusMode: mode }).catch(() => {})
    }
    clearTimeout(refocusTimer.current)
    if (mode === 'single-shot' && modes.includes('continuous')) {
      refocusTimer.current = setTimeout(() => void apply(track, { focusMode: 'continuous' }).catch(() => {}), 2500)
    }
  }, [])

  return { videoRef, status, error, torchSupported, torchOn, toggleTorch, zoomRange, zoom, setZoom, focusAt }
}
