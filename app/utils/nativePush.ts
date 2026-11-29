/** This phone's push token, or null when notifications are not allowed or it can't be read quickly. */
export async function currentPushToken(): Promise<string | null> {
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging')
    if ((await FirebaseMessaging.checkPermissions()).receive !== 'granted') return null
    const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), 3000))
    const result = await Promise.race([FirebaseMessaging.getToken(), timeout])
    return result?.token ?? null
  }
  catch {
    return null
  }
}
