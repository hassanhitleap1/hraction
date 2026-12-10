// Everything the Android / iOS app adds on top of the web pages. Does nothing in a normal browser.
import { needsLightStatusIcons, safeAppLink } from '#shared/business/native'

export default defineNuxtPlugin((nuxtApp) => {
  if (!useNativeApp()) return

  const { loggedIn, user, session } = useUserSession()
  const router = useRouter()
  const menuOpen = useState('menuOpen', () => false)

  // Only the real owner of the account registers his phone (not before setup, not during "log in as")
  const canRegister = computed(
    () => loggedIn.value && !user.value?.mustChangePassword && !session.value?.impersonator,
  )

  onNuxtReady(async () => {
    const { App } = await import('@capacitor/app')
    const { Capacitor, SystemBars, SystemBarsStyle } = await import('@capacitor/core')
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging')

    // Status bar icons must stay visible on the dark sign-in screens and the light ones
    const probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)'
    document.body.appendChild(probe)
    const styleSystemBars = () => {
      const darkScreen = router.currentRoute.value.meta.layout === 'auth'
      const lightIcons = needsLightStatusIcons(darkScreen, parseFloat(getComputedStyle(probe).paddingTop) || 0)
      // "Dark" / "Light" describe the background: Dark gives light icons
      SystemBars.setStyle({ style: lightIcons ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
    }
    router.afterEach(styleSystemBars)
    styleSystemBars()

    // Android back button: close the menu, else go back, else leave the app in the background
    App.addListener('backButton', ({ canGoBack }) => {
      const atRoot = ['/', '/login', '/setup'].includes(router.currentRoute.value.path)
      if (menuOpen.value) menuOpen.value = false
      else if (canGoBack && !atRoot) router.back()
      else App.minimizeApp()
    })

    // Android 8+: a notification's sound comes from its channel. The id must match the server (server/utils/push.ts);
    // the sound is android/app/src/main/res/raw/notification.wav. Android never changes the sound of an existing
    // channel, so to use a new sound give the channel a new id here and on the server.
    if (Capacitor.getPlatform() === 'android') {
      for (const id of ['hr_alerts', 'hr_alarm']) await FirebaseMessaging.deleteChannel({ id }).catch(() => {}) // old channels
      await FirebaseMessaging.createChannel({
        id: 'hr_notify',
        name: 'HR notifications',
        importance: 5, // high: sound and pop-up
        sound: 'notification.wav',
        vibration: true,
        visibility: 1, // shown in full on the lock screen
      }).catch(e => console.warn('Notification channel failed', e))
    }

    const sendToken = (token: string) =>
      $fetch('/api/devices', { method: 'POST', body: { token, platform: Capacitor.getPlatform() } })

    async function register() {
      if (!canRegister.value) return
      let { receive } = await FirebaseMessaging.checkPermissions()
      if (receive === 'prompt' || receive === 'prompt-with-rationale') {
        receive = (await FirebaseMessaging.requestPermissions()).receive
      }
      if (receive !== 'granted') return
      const { token } = await FirebaseMessaging.getToken()
      await sendToken(token)
    }
    // One at a time; a failure is retried the next time the app is opened
    let queue = Promise.resolve()
    const safeRegister = () => {
      queue = queue.then(register).catch(e => console.warn('Push registration failed', e))
    }

    await FirebaseMessaging.addListener('tokenReceived', ({ token }) => {
      if (canRegister.value) sendToken(token).catch(e => console.warn('Push registration failed', e))
    })

    // A tap on a notification opens the screen it is about
    await FirebaseMessaging.addListener('notificationActionPerformed', ({ notification }) => {
      const link = safeAppLink((notification.data as { link?: unknown } | undefined)?.link)
      if (!link) return
      nuxtApp.runWithContext(async () => {
        await navigateTo(link)
        await refreshNuxtData()
      })
    })

    // Arrived while the app is open: update the bell badge
    await FirebaseMessaging.addListener('notificationReceived', () => {
      nuxtApp.runWithContext(() => refreshNuxtData('unread'))
    })

    App.addListener('resume', () => {
      safeRegister()
      if (loggedIn.value) nuxtApp.runWithContext(() => refreshNuxtData('unread'))
    })

    watch(canRegister, safeRegister, { immediate: true })
  })
})
