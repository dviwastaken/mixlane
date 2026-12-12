/** What the Electron shell exposes to the page (electron/preload.cjs). Absent in a plain browser. */
export interface MixlaneNative {
  /** real path of a dropped file */
  pathForFile?: (file: File) => string | null
  /** files the app was asked to open: command line, "Open with Mixlane", a second launch */
  onOpenFile?: (cb: (path: string) => void) => void
}

export const native = (): MixlaneNative | undefined => (window as unknown as { mixlaneNative?: MixlaneNative }).mixlaneNative
