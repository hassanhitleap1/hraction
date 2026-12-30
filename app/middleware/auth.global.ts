// Every page needs a logged-in user, except the public pages below.
// Visitors who aren't logged in land on the Action Group welcome page first.
// Users who haven't changed their default password are kept on /setup.
// Pages can restrict roles with: definePageMeta({ roles: ['HR', 'IT', 'CEO'] })
export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn, user } = useUserSession()

  // Let Nuxt's error page handle unknown routes so anonymous visitors get HTTP 404,
  // instead of being redirected to the public landing page with a misleading 200.
  if (to.matched.length === 0) return

  // The app starts at the sign-in screen and has no self-registration
  if ((to.path === '/welcome' || to.path === '/register') && useNativeApp()) return navigateTo('/login')

  // The landing page and the privacy policy are open to everyone (logged in or not)
  if (['/welcome', '/privacy', '/about', '/contact', '/terms'].includes(to.path)) return

  if (to.path === '/login' || to.path === '/register') {
    if (loggedIn.value) return navigateTo(user.value?.mustChangePassword ? '/setup' : '/')
    return
  }

  if (!loggedIn.value || !user.value) return navigateTo('/welcome')

  if (user.value.mustChangePassword && to.path !== '/setup') return navigateTo('/setup')
  if (!user.value.mustChangePassword && to.path === '/setup') return navigateTo('/')

  const roles = to.meta.roles
  if (roles && !roles.includes(user.value.role)) return navigateTo('/')

  // Every authenticated workspace screen shares one shell. Public and auth pages
  // return above and keep their dedicated layouts.
  setPageLayout(to.path === '/setup' ? 'auth' : 'default')
})
