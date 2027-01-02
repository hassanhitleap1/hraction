<script setup lang="ts">
const { t, locale, setLocale } = useI18n()
const { user, session, fetch: refreshSession } = useUserSession()
const perms = usePermissions()
const route = useRoute()
const logout = useLogout()
const sidebarOpen = useState('workspaceSidebarOpen', () => false)
watch(() => route.fullPath, () => { sidebarOpen.value = false })

const { data: unread } = useNuxtData<{ unread: number }>('unread')
const { data: mobileTasks } = useFetch<{ status: string }[]>('/api/tasks', { key: 'mobile-task-badges', default: () => [] })
const { data: mobileRequests } = useFetch<{ status: string }[]>('/api/requests', { key: 'mobile-request-badges', query: { scope: 'mine' }, default: () => [] })
const { data: mobileSalaries } = useFetch<{ signedAt: string | null }[]>('/api/me/salaries', { key: 'mobile-salary-badges', default: () => [] })

interface WorkspaceNavItem { to: string, icon: string, label: string, show: boolean, exact?: boolean }
const nav = computed<WorkspaceNavItem[]>(() => [
  { to: '/', icon: 'bi-house-door', label: t('nav.home'), show: true, exact: true },
  { to: '/admin', icon: 'bi-grid-1x2-fill', label: t('adminDashboard.title'), show: perms.hasTeam.value, exact: true },
  { to: '/attendance', icon: 'bi-calendar-check', label: t('nav.attendance'), show: true },
  { to: '/announcements', icon: 'bi-megaphone', label: t('nav.announcements'), show: true },
  { to: '/tasks', icon: 'bi-list-check', label: t('tasks.title'), show: true },
  { to: '/tickets', icon: 'bi-inbox', label: t('tickets.title'), show: true },
  { to: '/notifications', icon: 'bi-bell', label: t('nav.notifications'), show: true },
  { to: '/requests', icon: 'bi-clipboard-check', label: t('requests.homeTitle'), show: true },
  { to: '/requests/hourly-leave', icon: 'bi-clock-history', label: t('kinds.HOURLY_LEAVE_plural'), show: true },
  { to: '/requests/vacation', icon: 'bi-calendar2-heart', label: t('kinds.VACATION_plural'), show: true },
  { to: '/requests/advance', icon: 'bi-cash-coin', label: t('kinds.ADVANCE_plural'), show: true },
  { to: '/deductions', icon: 'bi-receipt', label: t('nav.deductions'), show: true },
  { to: '/approvals', icon: 'bi-check2-square', label: t('nav.approvals'), show: perms.isApprover.value },
  { to: '/employees', icon: 'bi-people', label: t('nav.employees'), show: perms.hasTeam.value },
  { to: '/reports', icon: 'bi-bar-chart', label: t('nav.reports'), show: perms.canViewAll.value },
  { to: '/admin/payroll', icon: 'bi-wallet2', label: t('nav.payroll'), show: perms.hasTeam.value },
  { to: '/salary', icon: 'bi-file-earmark-text', label: t('salary.title'), show: true },
  { to: '/custody', icon: 'bi-box-seam', label: t('custody.title'), show: true },
  { to: '/discipline', icon: 'bi-award', label: t('discipline.title'), show: perms.canManage.value },
  { to: '/offboarding', icon: 'bi-person-dash', label: t('offboarding.title'), show: perms.canManage.value },
  { to: '/documents', icon: 'bi-folder2-open', label: t('nav.documents'), show: true },
  { to: '/admin/import', icon: 'bi-cloud-arrow-up', label: t('nav.import'), show: perms.canManage.value },
  { to: '/admin/attendance-locations', icon: 'bi-geo-alt', label: t('nav.attendanceLocations'), show: perms.canManage.value },
  { to: '/admin/deduction-types', icon: 'bi-dash-circle', label: t('nav.deductionTypes'), show: perms.canViewAll.value },
  { to: '/admin/allowance-types', icon: 'bi-plus-circle', label: t('allowances.typesTitle'), show: perms.canViewAll.value },
  { to: '/admin/settings', icon: 'bi-gear', label: t('nav.settings'), show: perms.canViewAll.value },
  { to: '/profile', icon: 'bi-person-circle', label: t('nav.profile'), show: true },
].filter(item => item.show))

const navGroups = computed(() => [
  { label: t('nav.groups.workspace'), paths: ['/', '/admin', '/attendance', '/announcements', '/tasks', '/tickets', '/notifications'] },
  { label: t('nav.groups.requests'), paths: ['/requests', '/requests/hourly-leave', '/requests/vacation', '/requests/advance', '/deductions', '/approvals'] },
  { label: t('nav.groups.people'), paths: ['/employees', '/reports', '/admin/payroll', '/salary', '/custody', '/discipline', '/offboarding', '/documents'] },
  { label: t('nav.groups.settings'), paths: ['/admin/import', '/admin/attendance-locations', '/admin/deduction-types', '/admin/allowance-types', '/admin/settings', '/profile'] },
].map(group => ({ label: group.label, items: nav.value.filter(item => group.paths.includes(item.to)) })).filter(group => group.items.length))

const isActive = (to: string, exact = false) => exact ? route.path === to : route.path === to || route.path.startsWith(`${to}/`)
const mobileNav = computed(() => [
  { ...nav.value.find(item => item.to === '/')!, label: t('nav.home') },
  { ...nav.value.find(item => item.to === '/tasks')!, label: t('tasks.myTasks') },
  { ...nav.value.find(item => item.to === '/requests')!, label: t('requests.homeTitle') },
  { ...nav.value.find(item => item.to === '/salary')!, label: t('salary.title') },
  { ...nav.value.find(item => item.to === '/profile')!, label: t('nav.account') },
])
const mobileActive = (to: string) => to === '/requests' ? route.path.startsWith('/requests') || route.path.startsWith('/request/') || route.path.startsWith('/deductions') : isActive(to)
const mobileBadge = (to: string) => to === '/tasks'
  ? mobileTasks.value?.filter(task => task.status !== 'DONE').length ?? 0
  : to === '/requests'
    ? mobileRequests.value?.filter(request => request.status.startsWith('PENDING')).length ?? 0
    : to === '/salary'
      ? mobileSalaries.value?.filter(salary => !salary.signedAt).length ?? 0
      : 0

const pageTitle = computed(() => {
  const candidates = nav.value.filter(item => isActive(item.to, item.exact)).sort((a, b) => b.to.length - a.to.length)
  if (route.path.startsWith('/request/')) return t('requests.homeTitle')
  return candidates[0]?.label ?? t('nav.home')
})
const pageDescription = computed(() => route.path === '/admin' ? t('adminDashboard.subtitle') : '')
const impersonator = computed(() => session.value?.impersonator)
const stopping = ref(false)

async function switchLanguage() {
  const next = locale.value === 'ar' ? 'en' : 'ar'
  await setLocale(next)
  await $fetch('/api/me', { method: 'PATCH', body: { locale: next } }).catch(() => {})
  await refreshSession()
}

async function stopImpersonating() {
  stopping.value = true
  try {
    await $fetch('/api/auth/stop-impersonating', { method: 'POST' })
    window.location.href = '/employees'
  }
  catch { stopping.value = false }
}

function onSidebarKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') sidebarOpen.value = false
}
onMounted(() => window.addEventListener('keydown', onSidebarKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onSidebarKeydown))

const direction = computed<'rtl' | 'ltr'>(() => locale.value === 'ar' ? 'rtl' : 'ltr')
useHead(() => ({
  htmlAttrs: { dir: direction.value, lang: locale.value },
  bodyAttrs: { class: direction.value === 'rtl' ? 'layout-fixed sidebar-expand-lg layout-rtl adminlte-shell' : 'layout-fixed sidebar-expand-lg adminlte-shell' },
  link: [
    { key: 'adminlte-theme', rel: 'stylesheet', href: `https://cdn.jsdelivr.net/npm/admin-lte@4.10.6/dist/css/adminlte${direction.value === 'rtl' ? '.rtl' : ''}.min.css` },
    { key: 'adminlte-icons', rel: 'stylesheet', href: 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/bootstrap-icons.min.css' },
  ],
}))
</script>

<template>
  <div class="app-wrapper oia-workspace" :class="{ 'sidebar-open': sidebarOpen }">
    <div v-if="impersonator" class="workspace-impersonation">
      <AppIcon name="user" :size="18" />
      <p class="flex-1">{{ t('impersonate.banner', { name: user?.name, admin: impersonator.name }) }}</p>
      <button class="btn btn-sm btn-dark" type="button" :disabled="stopping" @click="stopImpersonating">{{ t('impersonate.stop') }}</button>
    </div>

    <LiveNotifications />

    <header class="app-header navbar navbar-expand bg-body">
      <div class="container-fluid">
        <button class="btn btn-link d-lg-none me-2 text-body" type="button" :aria-label="t('nav.menu')" :aria-expanded="sidebarOpen" aria-controls="workspace-navigation" @click="sidebarOpen = !sidebarOpen">
          <i class="bi bi-list fs-4" />
        </button>
        <div class="navbar-brand fw-bold m-0">{{ pageTitle }}</div>
        <ul class="navbar-nav ms-auto align-items-center gap-1">
          <li class="nav-item"><button class="nav-link" type="button" :aria-label="locale === 'ar' ? 'English' : 'العربية'" @click="switchLanguage"><i class="bi bi-translate" /></button></li>
          <li class="nav-item"><NuxtLink to="/notifications" class="nav-link position-relative" :aria-label="t('nav.notifications')"><i class="bi bi-bell" /><span v-if="unread?.unread" class="workspace-unread">{{ unread.unread > 99 ? '99+' : unread.unread }}</span></NuxtLink></li>
          <li class="nav-item"><NuxtLink to="/profile" class="nav-link d-flex align-items-center gap-2"><span class="admin-avatar">{{ user?.name?.slice(0, 1) }}</span><span class="d-none d-md-inline small fw-semibold">{{ user?.name }}</span></NuxtLink></li>
        </ul>
      </div>
    </header>

    <aside class="app-sidebar" data-bs-theme="dark">
      <div class="sidebar-brand"><NuxtLink to="/" class="brand-link"><span class="brand-image action-mark">A</span><span class="brand-text fw-semibold">Action HR</span></NuxtLink></div>
      <div class="workspace-user">
        <span class="admin-avatar">{{ user?.name?.slice(0, 1) }}</span>
        <span class="min-w-0"><strong class="d-block text-truncate">{{ user?.name }}</strong><small>{{ user?.role ? t(`roles.${user.role}`) : '' }}</small></span>
      </div>
      <div id="workspace-navigation" class="sidebar-wrapper">
        <nav class="mt-2" :aria-label="t('nav.menu')">
          <ul class="nav sidebar-menu flex-column">
            <li v-for="group in navGroups" :key="group.label" class="workspace-nav-group">
              <span class="nav-header">{{ group.label }}</span>
              <ul class="nav workspace-nav-list flex-column">
                <li v-for="item in group.items" :key="item.to" class="nav-item">
                  <NuxtLink :to="item.to" class="nav-link" :class="{ active: isActive(item.to, item.exact) }" :aria-current="isActive(item.to, item.exact) ? 'page' : undefined">
                    <i class="nav-icon bi" :class="item.icon" /><p>{{ item.label }}</p>
                  </NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </nav>
        <div class="sidebar-footer">
          <button class="btn btn-sm btn-outline-light w-100 mb-2" type="button" @click="switchLanguage"><i class="bi bi-translate me-1" />{{ locale === 'ar' ? 'English' : 'العربية' }}</button>
          <button class="btn btn-sm btn-light w-100" type="button" @click="logout"><i class="bi bi-box-arrow-right me-1" />{{ t('nav.logout') }}</button>
        </div>
      </div>
    </aside>

    <Teleport to="body">
      <div v-if="sidebarOpen" class="workspace-mobile-menu-layer d-lg-none">
        <button class="workspace-mobile-menu-backdrop" type="button" :aria-label="t('common.close')" @click="sidebarOpen = false" />
        <aside class="workspace-mobile-drawer" data-bs-theme="dark">
          <div class="workspace-mobile-drawer-header">
            <NuxtLink to="/" class="brand-link"><span class="brand-image action-mark">A</span><span class="brand-text fw-semibold">Action HR</span></NuxtLink>
            <button class="workspace-mobile-drawer-close" type="button" :aria-label="t('common.close')" @click="sidebarOpen = false"><i class="bi bi-x-lg" /></button>
          </div>
          <div class="workspace-user">
            <span class="admin-avatar">{{ user?.name?.slice(0, 1) }}</span>
            <span class="min-w-0"><strong class="d-block text-truncate">{{ user?.name }}</strong><small>{{ user?.role ? t(`roles.${user.role}`) : '' }}</small></span>
          </div>
          <div class="sidebar-wrapper">
            <nav class="mt-2" :aria-label="t('nav.menu')">
              <ul class="nav sidebar-menu flex-column">
                <li v-for="group in navGroups" :key="group.label" class="workspace-nav-group">
                  <span class="nav-header">{{ group.label }}</span>
                  <ul class="nav workspace-nav-list flex-column">
                    <li v-for="item in group.items" :key="item.to" class="nav-item">
                      <NuxtLink :to="item.to" class="nav-link" :class="{ active: isActive(item.to, item.exact) }" :aria-current="isActive(item.to, item.exact) ? 'page' : undefined">
                        <i class="nav-icon bi" :class="item.icon" /><p>{{ item.label }}</p>
                      </NuxtLink>
                    </li>
                  </ul>
                </li>
              </ul>
            </nav>
            <div class="sidebar-footer">
              <button class="btn btn-sm btn-outline-light w-100 mb-2" type="button" @click="switchLanguage"><i class="bi bi-translate me-1" />{{ locale === 'ar' ? 'English' : 'Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©' }}</button>
              <button class="btn btn-sm btn-light w-100" type="button" @click="logout"><i class="bi bi-box-arrow-right me-1" />{{ t('nav.logout') }}</button>
            </div>
          </div>
        </aside>
      </div>
    </Teleport>

    <main class="app-main">
      <div v-if="pageDescription || route.path !== '/'" class="app-content-header">
        <div class="container-fluid d-flex align-items-center justify-content-between gap-3">
          <div v-if="pageDescription" class="min-w-0"><p class="workspace-page-description mb-0">{{ pageDescription }}</p></div>
          <ol class="breadcrumb m-0 small"><li class="breadcrumb-item"><NuxtLink to="/">Action HR</NuxtLink></li><li v-if="route.path !== '/'" class="breadcrumb-item active">{{ pageTitle }}</li></ol>
        </div>
      </div>
      <div class="app-content"><div id="main-content" class="container-fluid workspace-content"><slot /></div></div>
    </main>
    <footer class="app-footer small text-secondary"><strong>Action HR</strong></footer>

    <nav v-if="!impersonator" class="workspace-bottom-nav d-lg-none" :aria-label="t('nav.menu')">
      <NuxtLink v-for="item in mobileNav" :key="item.to" :to="item.to" class="workspace-bottom-link" :class="{ active: mobileActive(item.to) }" :aria-current="mobileActive(item.to) ? 'page' : undefined">
        <span class="workspace-bottom-icon"><i class="bi" :class="item.icon" /><span v-if="mobileBadge(item.to)" class="workspace-bottom-badge">{{ mobileBadge(item.to) > 99 ? '99+' : mobileBadge(item.to) }}</span></span>
        <span class="workspace-bottom-label">{{ item.label }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>

<style src="~/assets/css/workspace-shell.css"></style>
