/** Logs out. In the app, this phone also stops receiving notifications and forgets opened files. */
export function useLogout() {
  const { clear } = useUserSession()
  const native = useNativeApp()

  return async () => {
    const deviceToken = native ? await currentPushToken() : await forgetWebPush()
    await $fetch('/api/auth/logout', { method: 'POST', body: deviceToken ? { deviceToken } : {} })
    if (native) await clearOpenedFiles()
    await clear()
    clearNuxtData()
    await navigateTo('/login')
  }
}
