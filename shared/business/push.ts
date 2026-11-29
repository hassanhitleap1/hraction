// Rules for sending phone notifications (no Firebase code here, so it can be tested).

/** Splits a list into batches (Firebase accepts at most 500 tokens per send). */
export function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = []
  for (let i = 0; i < items.length; i += size) batches.push(items.slice(i, i + size))
  return batches
}

const DEAD_TOKEN_ERRORS = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']

/** True when the app was removed or the token replaced, so the stored token can be deleted. */
export function isDeadTokenError(code: string | undefined): boolean {
  return code !== undefined && DEAD_TOKEN_ERRORS.includes(code)
}

/**
 * The app refreshes its token every time it is opened while logged in. A token older than one
 * session lifetime belongs to a session that has expired, so it no longer receives anything.
 */
export function oldestActiveTokenDate(now: Date, sessionSeconds: number): Date {
  return new Date(now.getTime() - sessionSeconds * 1000)
}
