// Rules used by the Android / iOS app (the same web pages, opened inside the app).

/** Added to the user agent by capacitor.config.ts, so server and browser both know it's the app. */
export const NATIVE_UA_TAG = 'HRActionApp'

export function isNativeUserAgent(userAgent: string | undefined | null): boolean {
  return !!userAgent?.includes(NATIVE_UA_TAG)
}

/**
 * Status bar icons are light only when a dark screen is drawn under the status bar. Older Android
 * versions pad the page instead (top inset 0), leaving a white strip that needs dark icons.
 */
export function needsLightStatusIcons(darkScreen: boolean, topInset: number): boolean {
  return darkScreen && topInset > 0
}

/** A notification link is followed only when it points inside the app. */
export function safeAppLink(link: unknown): string | null {
  return typeof link === 'string' && /^\/(?![/\\])/.test(link) ? link : null
}

const MAX_NAME = 80

/** A file name that is safe to save on the phone (Arabic letters are kept). */
export function cachedFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\\/:*?"<>|\x00-\x1F]/g, '_').replace(/^\.+/, '').trim()
  if (!clean) return 'file'
  if (clean.length <= MAX_NAME) return clean
  const ext = /\.[A-Za-z0-9]{1,8}$/.exec(clean)?.[0] ?? ''
  return clean.slice(0, MAX_NAME - ext.length) + ext
}

/** Size of a photo after shrinking its longest side to `max` (never enlarged). */
export function fitWithin(width: number, height: number, max: number): { width: number, height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}
