// Push notifications in a normal web browser (Firebase Cloud Messaging). The Android / iOS app uses
// app/plugins/native.client.ts instead. Off until the NUXT_PUBLIC_FIREBASE_* settings are set.

const TOKEN_KEY = 'hrWebPushToken'

function firebaseConfig() {
  const c = useRuntimeConfig().public.firebase
  return c.apiKey && c.appId && c.projectId && c.messagingSenderId ? c : null
}

async function firebaseMessaging() {
  const config = firebaseConfig()
  if (!config) return null
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) return null
  const { getApps, initializeApp } = await import('firebase/app')
  const { getMessaging, isSupported } = await import('firebase/messaging')
  if (!(await isSupported())) return null
  const { vapidKey, ...appConfig } = config
  const app = getApps()[0] ?? initializeApp(appConfig)
  return { messaging: getMessaging(app), appConfig, vapidKey }
}

/** True when this browser can receive push notifications from the site. */
export async function webPushSupported(): Promise<boolean> {
  return import.meta.client && (await firebaseMessaging().catch(() => null)) !== null
}

/**
 * Asks to allow notifications (when `ask` and not decided yet), then saves this browser's token for the
 * logged-in user. Returns the token, or null when notifications are not allowed / not supported.
 */
export async function registerWebPush(ask: boolean): Promise<string | null> {
  const fb = await firebaseMessaging()
  if (!fb) return null
  let permission = Notification.permission
  if (permission === 'default' && ask) permission = await Notification.requestPermission()
  if (permission !== 'granted') return null

  const { getToken } = await import('firebase/messaging')
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${new URLSearchParams(fb.appConfig as Record<string, string>)}`,
  )
  const token = await getToken(fb.messaging, { serviceWorkerRegistration, ...(fb.vapidKey ? { vapidKey: fb.vapidKey } : {}) })
  if (!token) return null
  await $fetch('/api/devices', { method: 'POST', body: { token, platform: 'web' } })
  localStorage.setItem(TOKEN_KEY, token)
  return token
}

/** Calls back when a notification arrives while the site is open (the page shows its own pop-up). */
export async function onWebPushMessage(callback: () => void) {
  const fb = await firebaseMessaging()
  if (!fb) return
  const { onMessage } = await import('firebase/messaging')
  onMessage(fb.messaging, callback)
}

/** On logout: this browser stops receiving notifications. Returns the old token so the server deletes it. */
export async function forgetWebPush(): Promise<string | null> {
  const token = localStorage.getItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
  try {
    const fb = await firebaseMessaging()
    if (fb && token) await (await import('firebase/messaging')).deleteToken(fb.messaging)
  }
  catch (e) {
    console.warn('Could not delete the web push token', e)
  }
  return token
}
