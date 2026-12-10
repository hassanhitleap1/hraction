// Web browsers: asks to allow notifications when the site is opened, and saves this browser's token for the
// logged-in user (refreshed every time the site is opened). The Android / iOS app uses native.client.ts.
export default defineNuxtPlugin((nuxtApp) => {
  if (useNativeApp()) return

  const { loggedIn, user, session } = useUserSession()
  // Only the real owner of the account registers his browser (not before setup, not during "log in as")
  const canRegister = computed(
    () => loggedIn.value && !user.value?.mustChangePassword && !session.value?.impersonator,
  )

  onNuxtReady(async () => {
    if (!(await webPushSupported())) return

    const register = () => registerWebPush(true).catch(e => console.warn('Web push registration failed', e))

    // Some browsers (Safari, Firefox) only show the question after a tap: ask again on the first one
    const askOnTap = () => {
      window.removeEventListener('pointerdown', askOnTap)
      if (canRegister.value && Notification.permission === 'default') register()
    }

    watch(canRegister, async (can) => {
      if (!can) return
      await register()
      if (Notification.permission === 'default') window.addEventListener('pointerdown', askOnTap)
    }, { immediate: true })

    // Arrived while the site is open: the bell and the pop-up (LiveNotifications) update right away
    await onWebPushMessage(() => nuxtApp.runWithContext(() => refreshNuxtData('unread')))
  })
})
