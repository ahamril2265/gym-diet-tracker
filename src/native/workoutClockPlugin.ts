import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** The app's own Android plugin: android/app/src/main/java/com/gymdiettracker/app/WorkoutClockPlugin.java */
export interface WorkoutClockPlugin {
  show(options: {
    workoutId: string
    title: string
    startedAt: number
    restEndAt: number | null
    restTotalMs: number
    nextLabel: string | null
  }): Promise<void>
  hide(): Promise<void>
  getState(): Promise<{ active: boolean; restEndAt?: number | null; restTotalMs: number }>
  consumeRoute(): Promise<{ route?: string | null }>
  setKeepAwake(options: { on: boolean }): Promise<void>
  exactAlarmStatus(): Promise<{ granted: boolean }>
  openExactAlarmSettings(): Promise<void>
  addListener(event: 'restChanged', fn: (e: { restEndAt?: number | null; restTotalMs: number }) => void): Promise<PluginListenerHandle>
  addListener(event: 'openRoute', fn: (e: { route: string }) => void): Promise<PluginListenerHandle>
}

export const WorkoutClock = registerPlugin<WorkoutClockPlugin>('WorkoutClock')
