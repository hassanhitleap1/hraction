import { isNativeUserAgent } from '#shared/business/native'

/** True inside the Android / iOS app (same answer on the server and in the browser). */
export function useNativeApp(): boolean {
  const userAgent = import.meta.server ? useRequestHeaders(['user-agent'])['user-agent'] : navigator.userAgent
  return isNativeUserAgent(userAgent)
}
