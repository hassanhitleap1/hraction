<script setup lang="ts">
const { t, locale, setLocale } = useI18n()
const { user, session, fetch: refreshSession } = useUserSession()
const perms = usePermissions()
const route = useRoute()
const menuOpen = useState('menuOpen', () => false) // the app's back button closes it too
watch(() => route.fullPath, () => { menuOpen.value = false })

// Unread notifications badge — fetched and kept fresh by <LiveNotifications>
const { data: unread } = useNuxtData<{ unread: number }>('unread')
const { data: mobileTasks } = useFetch<{ status: string }[]>('/api/tasks', { key: 'mobile-task-badges', default: () => [] })
const { data: mobileRequests } = useFetch<{ status: string }[]>('/api/requests', { key: 'mobile-request-badges', query: { scope: 'mine' }, default: () => [] })
const { data: mobileSalaries } = useFetch<{ signedAt: string | null }[]>('/api/me/salaries', { key: 'mobile-salary-badges', default: () => [] })

const nav = computed(() => [
  { to: '/', icon: 'home', label: t('nav.home'), show: true },
  { to: '/admin', icon: 'chart', label: t('adminDashboard.title'), show: perms.hasTeam.value },
  { to: '/notifications', icon: 'bell', label: t('nav.notifications'), show: true },
  { to: '/attendance', icon: 'clock', label: t('nav.attendance'), show: true },
  { to: '/announcements', icon: 'megaphone', label: t('nav.announcements'), show: true },
  { to: '/tasks', icon: 'check', label: t('tasks.title'), show: true },
  { to: '/tickets', icon: 'inbox', label: t('tickets.title'), show: true },
  { to: '/salary', icon: 'money', label: t('nav.payroll'), show: true },
  { to: '/requests/hourly-leave', icon: 'leave', label: t('kinds.HOURLY_LEAVE_plural'), show: true },
  { to: '/requests/vacation', icon: 'vacation', label: t('kinds.VACATION_plural'), show: true },
  { to: '/requests/advance', icon: 'advance', label: t('kinds.ADVANCE_plural'), show: true },
  { to: '/deductions', icon: 'deduction', label: t('nav.deductions'), show: true },
  { to: '/approvals', icon: 'inbox', label: t('nav.approvals'), show: perms.isApprover.value },
  { to: '/employees', icon: 'users', label: t('nav.employees'), show: perms.hasTeam.value },
  { to: '/reports', icon: 'chart', label: t('nav.reports'), show: perms.canViewAll.value },
  { to: '/admin/payroll', icon: 'money', label: t('nav.payroll'), show: perms.hasTeam.value },
  { to: '/custody', icon: 'file', label: t('custody.title'), show: true },
  { to: '/discipline', icon: 'warning', label: t('discipline.title'), show: perms.canManage.value },
  { to: '/offboarding', icon: 'user', label: t('offboarding.title'), show: perms.canManage.value },
  { to: '/admin/import', icon: 'upload', label: t('nav.import'), show: perms.canManage.value },
  { to: '/admin/deduction-types', icon: 'deduction', label: t('nav.deductionTypes'), show: perms.canViewAll.value },
  { to: '/admin/allowance-types', icon: 'money', label: t('allowances.typesTitle'), show: perms.canViewAll.value },
  { to: '/admin/attendance-locations', icon: 'pin', label: t('nav.attendanceLocations'), show: perms.canManage.value },
  { to: '/admin/settings', icon: 'settings', label: t('nav.settings'), show: perms.canViewAll.value },
  { to: '/documents', icon: 'paperclip', label: t('nav.documents'), show: true },
  { to: '/profile', icon: 'user', label: t('nav.profile'), show: true },
].filter(i => i.show))
const navGroups = computed(() => [
  { label: t('nav.groups.workspace'), items: nav.value.filter(item => ['/', '/admin', '/notifications', '/attendance', '/announcements', '/tasks', '/tickets'].includes(item.to)) },
  { label: t('nav.groups.requests'), items: nav.value.filter(item => ['/requests/hourly-leave', '/requests/vacation', '/requests/advance', '/deductions', '/approvals'].includes(item.to)) },
  { label: t('nav.groups.people'), items: nav.value.filter(item => ['/employees', '/reports', '/admin/payroll', '/salary', '/documents', '/custody', '/discipline', '/offboarding'].includes(item.to)) },
  { label: t('nav.groups.settings'), items: nav.value.filter(item => ['/admin/import', '/admin/deduction-types', '/admin/allowance-types', '/admin/attendance-locations', '/admin/settings', '/profile'].includes(item.to)) },
].filter(group => group.items.length))
const mobileNavGroups = computed(() => {
  const requests = navGroups.value.find(group => group.items.some(item => item.to.startsWith('/requests/')))
  return [...(requests ? [requests] : []), ...navGroups.value.filter(group => group !== requests)]
})
const mobileNav = computed(() => [
  nav.value.find(item => item.to === '/')!,
  { ...nav.value.find(item => item.to === '/tasks')!, label: t('tasks.myTasks') },
  { ...nav.value.find(item => item.to === '/requests/hourly-leave')!, to: '/requests', icon: 'check', label: t('requests.homeTitle') },
  { ...nav.value.find(item => item.to === '/salary')!, icon: 'file', label: t('salary.title') },
  { ...nav.value.find(item => item.to === '/profile')!, label: t('nav.account') },
])
const mobileBadge = (to: string) => to === '/tasks'
  ? mobileTasks.value?.filter(task => task.status !== 'DONE').length ?? 0
  : to === '/requests'
    ? mobileRequests.value?.filter(request => request.status.startsWith('PENDING')).length ?? 0
    : to === '/salary'
      ? mobileSalaries.value?.filter(salary => !salary.signedAt).length ?? 0
      : 0

const isActive = (to: string) => to === '/' ? route.path === '/' : to === '/admin' ? route.path === '/admin' : route.path.startsWith(to)
const isMobileActive = (to: string) => to === '/requests/hourly-leave' ? route.path.startsWith('/requests/') : isActive(to)

async function switchLanguage() {
  const next = locale.value === 'ar' ? 'en' : 'ar'
  await setLocale(next)
  await $fetch('/api/me', { method: 'PATCH', body: { locale: next } }).catch(() => {})
  await refreshSession()
}

// "Log in as": HR / IT go back to their own account
const impersonator = computed(() => session.value?.impersonator)
const stopping = ref(false)
async function stopImpersonating() {
  stopping.value = true
  try {
    await $fetch('/api/auth/stop-impersonating', { method: 'POST' })
    window.location.href = '/employees'
  }
  catch {
    stopping.value = false
  }
}

const logout = useLogout()
</script>

<template>
  <div class="employee-app-shell min-h-dvh pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">
    <!-- "Log in as" banner -->
    <div v-if="impersonator" class="fixed inset-x-0 bottom-0 z-40 bg-amber-400 pb-[env(safe-area-inset-bottom)] text-amber-950 shadow-[0_-4px_12px_rgba(0,0,0,.12)]">
      <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
        <AppIcon name="user" :size="18" />
        <p class="flex-1 font-medium">{{ t('impersonate.banner', { name: user?.name, admin: impersonator.name }) }}</p>
        <button type="button" class="rounded-lg bg-amber-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-60" :disabled="stopping" @click="stopImpersonating">
          {{ t('impersonate.stop') }}
        </button>
      </div>
    </div>

    <LiveNotifications />

    <!-- Top bar -->
    <header class="employee-topbar sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] text-slate-900 shadow-sm backdrop-blur md:ms-64 md:border-slate-700 md:bg-slate-900 md:text-white">
      <div class="mx-auto flex h-12 max-w-6xl items-center gap-2 px-3 sm:px-6 md:h-16 md:max-w-none md:px-8">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-200 md:hidden md:text-slate-200 md:hover:bg-white/10 md:hover:text-white"
          :aria-label="t('nav.menu')"
          aria-controls="mobile-nav"
          :aria-expanded="menuOpen"
          @click="menuOpen = true"
        >
          <AppIcon name="menu" />
        </button>

        <NuxtLink to="/" class="flex-1 truncate text-lg font-bold tracking-tight text-slate-900 md:hidden">{{ t('app.name') }}</NuxtLink>

        <NuxtLink
          to="/notifications"
          class="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-200 md:text-slate-200 md:hover:bg-white/10 md:hover:text-white"
          :aria-label="t('nav.notifications')"
        >
          <AppIcon name="bell" />
          <span
            v-if="unread?.unread"
            class="absolute end-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-bold text-white"
          >{{ unread.unread > 99 ? '99+' : unread.unread }}</span>
        </NuxtLink>

        <NuxtLink to="/profile" :aria-label="t('nav.profile')" class="ms-1">
          <UserAvatar :name="user?.name" :src="user?.photoUrl" :size="38" />
        </NuxtLink>
      </div>
    </header>

    <!-- Desktop navigation -->
    <aside class="employee-sidebar fixed inset-y-0 start-0 z-40 hidden w-64 flex-col bg-slate-900 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white shadow-xl md:flex">
      <NuxtLink to="/" class="flex min-h-20 items-center border-b border-white/10 px-6" :aria-label="t('app.name')">
        <BrandLogo name="group" :alt="t('app.name')" class="w-40" />
      </NuxtLink>
      <div class="border-b border-white/10 px-5 py-4">
        <p class="truncate text-sm font-semibold">{{ user?.name }}</p>
        <p class="mt-1 text-xs text-slate-400">{{ t(`roles.${user?.role}`) }}</p>
      </div>
      <nav class="flex-1 space-y-4 overflow-y-auto p-3" :aria-label="t('nav.menu')">
        <section v-for="group in navGroups" :key="group.label" :aria-label="group.label">
          <h2 class="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">{{ group.label }}</h2>
          <NuxtLink v-for="item in group.items" :key="item.to" :to="item.to" class="employee-sidebar-link flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300" :class="isActive(item.to) ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'" :aria-current="isActive(item.to) ? 'page' : undefined">
            <AppIcon :name="item.icon" :size="19" />{{ item.label }}
          </NuxtLink>
        </section>
      </nav>
      <div class="space-y-1 border-t border-white/10 p-3">
        <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white" @click="switchLanguage"><AppIcon name="globe" :size="19" />{{ locale === 'ar' ? 'English' : 'العربية' }}</button>
        <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-rose-200 transition hover:bg-rose-500/10 hover:text-rose-100" @click="logout"><AppIcon name="logout" :size="19" class="rtl:rotate-180" />{{ t('nav.logout') }}</button>
      </div>
    </aside>

    <!-- Mobile side menu -->
    <Transition
      enter-active-class="transition-opacity duration-200"
      leave-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    >
      <div v-if="menuOpen" class="fixed inset-0 z-40 bg-slate-900/40 md:hidden" @click="menuOpen = false" />
    </Transition>
    <aside
      id="mobile-nav"
      class="employee-sidebar fixed inset-y-0 start-0 z-50 flex w-80 max-w-[88vw] flex-col bg-slate-900 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white shadow-[0_20px_70px_rgba(15,23,42,0.3)] transition-transform duration-200 md:hidden"
      :class="menuOpen ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full'"
      :aria-hidden="!menuOpen"
      :inert="!menuOpen"
    >
      <div class="flex items-center gap-3 border-b border-white/10 p-5">
        <UserAvatar :name="user?.name" :src="user?.photoUrl" :size="44" />
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold text-white">{{ user?.name }}</p>
          <p class="text-xs text-slate-400">{{ t(`roles.${user?.role}`) }}</p>
        </div>
        <button type="button" class="rounded-lg p-2 text-slate-300 hover:bg-white/10" :aria-label="t('common.close')" @click="menuOpen = false">
          <AppIcon name="close" />
        </button>
      </div>

      <nav class="flex-1 space-y-4 overflow-y-auto p-3" :aria-label="t('nav.menu')">
        <section v-for="group in mobileNavGroups" :key="group.label" :aria-label="group.label">
          <h2 class="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">{{ group.label }}</h2>
          <NuxtLink
          v-for="item in group.items"
          :key="item.to"
          :to="item.to"
          class="employee-sidebar-link mb-1 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          :class="isActive(item.to) ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'"
          :aria-current="isActive(item.to) ? 'page' : undefined"
        >
          <AppIcon :name="item.icon" :size="20" />
          {{ item.label }}
          </NuxtLink>
        </section>
      </nav>

      <div class="space-y-1 border-t border-white/10 p-3">
        <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white" @click="switchLanguage">
          <AppIcon name="globe" :size="20" />
          {{ locale === 'ar' ? 'English' : 'العربية' }}
        </button>
        <button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-rose-200 hover:bg-rose-500/10" @click="logout">
          <AppIcon name="logout" :size="20" class="rtl:rotate-180" />
          {{ t('nav.logout') }}
        </button>
      </div>
    </aside>

    <main id="main-content" class="employee-main mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 md:ms-64 md:max-w-none md:px-8" :class="impersonator ? 'pb-28' : 'pb-20 md:pb-10'">
      <slot />
    </main>

    <nav v-if="!impersonator" class="employee-bottom-nav fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur md:hidden" :aria-label="t('nav.menu')">
      <NuxtLink v-for="item in mobileNav" :key="item.to" :to="item.to" class="employee-bottom-link flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors" :class="isMobileActive(item.to) ? 'text-teal-700' : 'text-slate-500 hover:bg-slate-50'" :aria-current="isMobileActive(item.to) ? 'page' : undefined">
        <span class="employee-bottom-icon relative rounded-2xl px-3 py-1" :class="isMobileActive(item.to) ? 'bg-teal-100' : ''"><AppIcon :name="item.icon" :size="20" /><span v-if="mobileBadge(item.to)" class="absolute -end-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white ring-2 ring-white">{{ mobileBadge(item.to) > 99 ? '99+' : mobileBadge(item.to) }}</span></span><span class="max-w-full truncate">{{ item.label }}</span>
      </NuxtLink>
    </nav>

  </div>
</template>
