/** Choose the right shell before page render so SSR and hydration agree. */
export default defineNuxtRouteMiddleware(() => {
  const perms = usePermissions()
  setPageLayout(perms.hasTeam.value ? 'admin' : 'default')
})
