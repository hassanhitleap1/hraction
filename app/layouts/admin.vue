<script setup lang="ts">
const { t, locale, setLocale } = useI18n()
const { user } = useUserSession()
const perms = usePermissions()
const route = useRoute()
const logout = useLogout()
const sidebarOpen = ref(false)

watch(() => route.fullPath, () => { sidebarOpen.value = false })

const direction = computed(() => locale.value === 'ar' ? 'rtl' : 'ltr')
const adminPages = computed(() => [
  { title: t('adminDashboard.title'), to: '/admin', icon: 'bi-grid-1x2-fill', exact: true, show: true },
  { title: t('nav.employees'), to: '/employees', icon: 'bi-people-fill', exact: false, show: true },
  { title: t('nav.attendance'), to: '/attendance', icon: 'bi-calendar-check', exact: false, show: true },
  { title: t('nav.approvals'), to: '/approvals', icon: 'bi-clipboard-check', exact: false, show: true },
  { title: t('tasks.title'), to: '/tasks', icon: 'bi-list-check', exact: false, show: true },
  { title: t('nav.payroll'), to: '/admin/payroll', icon: 'bi-wallet2', exact: false, show: true },
  { title: t('nav.reports'), to: '/reports', icon: 'bi-bar-chart', exact: false, show: perms.canViewAll.value },
  { title: t('custody.title'), to: '/custody', icon: 'bi-box-seam', exact: false, show: true },
  { title: t('discipline.title'), to: '/discipline', icon: 'bi-award', exact: false, show: perms.canManage.value },
  { title: t('offboarding.title'), to: '/offboarding', icon: 'bi-person-dash', exact: false, show: perms.canManage.value },
].filter(page => page.show !== false))
const settingsPages = computed(() => [
  { title: t('nav.import'), to: '/admin/import', icon: 'bi-cloud-arrow-up', show: perms.canManage.value },
  { title: t('nav.attendanceLocations'), to: '/admin/attendance-locations', icon: 'bi-geo-alt', show: perms.canManage.value },
  { title: t('nav.deductionTypes'), to: '/admin/deduction-types', icon: 'bi-dash-circle', show: perms.canViewAll.value },
  { title: t('allowances.typesTitle'), to: '/admin/allowance-types', icon: 'bi-plus-circle', show: perms.canViewAll.value },
  { title: t('nav.settings'), to: '/admin/settings', icon: 'bi-gear', show: perms.canViewAll.value },
].filter(page => page.show !== false))
const active = (to: string, exact = false) => exact ? route.path === to : route.path === to || route.path.startsWith(`${to}/`)
const pageTitle = computed(() => route.path === '/admin'
  ? t('adminDashboard.title')
  : adminPages.value.find(p => active(p.to, p.exact))?.title || settingsPages.value.find(p => active(p.to))?.title || t('adminDashboard.title'))
const pageDescription = computed(() => {
  if (route.path === '/admin') return t('adminDashboard.subtitle')
  if (route.path === '/admin/attendance-locations') return t('attendance.areas.hint')
  if (route.path === '/admin/import') return t('import.help')
  return ''
})
function onSidebarKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') sidebarOpen.value = false
}
onMounted(() => window.addEventListener('keydown', onSidebarKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onSidebarKeydown))

useHead(() => ({
  htmlAttrs: { dir: direction.value, lang: locale.value },
  bodyAttrs: { class: 'layout-fixed sidebar-expand-lg adminlte-shell' },
  link: [
    { key: 'adminlte-theme', rel: 'stylesheet', href: `https://cdn.jsdelivr.net/npm/admin-lte@4.10.6/dist/css/adminlte${direction.value === 'rtl' ? '.rtl' : ''}.min.css` },
    { key: 'adminlte-icons', rel: 'stylesheet', href: 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/bootstrap-icons.min.css' },
  ],
}))

async function switchLanguage() {
  const next = locale.value === 'ar' ? 'en' : 'ar'
  await setLocale(next)
  await $fetch('/api/me', { method: 'PATCH', body: { locale: next } }).catch(() => {})
}
</script>

<template>
  <div class="app-wrapper oia-admin" :class="{ 'sidebar-open': sidebarOpen }">
    <header class="app-header navbar navbar-expand bg-body">
      <div class="container-fluid">
        <button class="btn btn-link d-lg-none me-2 text-body" type="button" :aria-label="t('nav.menu')" :aria-expanded="sidebarOpen" aria-controls="admin-navigation" @click="sidebarOpen = !sidebarOpen">
          <i class="bi bi-list fs-4" />
        </button>
        <NuxtLink to="/admin" class="navbar-brand fw-bold m-0 d-flex align-items-center gap-2">
          <span class="oia-mark">OIA</span><span>HR</span>
        </NuxtLink>
        <ul class="navbar-nav ms-auto align-items-center gap-1">
          <li class="nav-item"><button class="nav-link" type="button" :aria-label="locale === 'ar' ? 'English' : 'العربية'" @click="switchLanguage"><i class="bi bi-translate" /></button></li>
          <li class="nav-item"><NuxtLink to="/notifications" class="nav-link" :aria-label="t('nav.notifications')"><i class="bi bi-bell" /></NuxtLink></li>
          <li class="nav-item"><NuxtLink to="/profile" class="nav-link d-flex align-items-center gap-2"><span class="admin-avatar">{{ user?.name?.slice(0, 1) }}</span><span class="d-none d-md-inline small fw-semibold">{{ user?.name }}</span></NuxtLink></li>
        </ul>
      </div>
    </header>

    <aside class="app-sidebar" data-bs-theme="dark">
      <div class="sidebar-brand"><NuxtLink to="/admin" class="brand-link"><span class="brand-image oia-mark">OIA</span><span class="brand-text fw-semibold">OIA HR</span></NuxtLink></div>
      <div id="admin-navigation" class="sidebar-wrapper">
        <nav class="mt-2" aria-label="قائمة الإدارة">
          <ul class="nav sidebar-menu flex-column" data-lte-toggle="treeview" role="menu">
            <li class="nav-header">{{ t('nav.groups.workspace') }}</li>
            <li v-for="item in adminPages" :key="item.to" class="nav-item">
              <NuxtLink :to="item.to" class="nav-link" :class="{ active: active(item.to, item.exact) }" :aria-current="active(item.to, item.exact) ? 'page' : undefined">
                <i class="nav-icon bi" :class="item.icon" /><p>{{ item.title }}</p>
              </NuxtLink>
            </li>
            <li class="nav-header">{{ t('nav.groups.settings') }}</li>
            <li v-for="item in settingsPages" :key="item.to" class="nav-item">
              <NuxtLink :to="item.to" class="nav-link" :class="{ active: active(item.to) }" :aria-current="active(item.to) ? 'page' : undefined">
                <i class="nav-icon bi" :class="item.icon" /><p>{{ item.title }}</p>
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <div class="sidebar-footer">
          <NuxtLink to="/" class="btn btn-sm btn-outline-light w-100 mb-2"><i class="bi bi-phone me-1" />{{ t('nav.home') }}</NuxtLink>
          <button class="btn btn-sm btn-light w-100" type="button" @click="logout"><i class="bi bi-box-arrow-right me-1" />{{ t('nav.logout') }}</button>
        </div>
      </div>
    </aside>

    <main class="app-main">
      <div class="app-content-header">
        <div class="container-fluid d-flex align-items-center justify-content-between gap-3">
          <div class="min-w-0"><h1 class="m-0 fs-4 fw-semibold">{{ pageTitle }}</h1><p v-if="pageDescription" class="admin-page-description mb-0 mt-1">{{ pageDescription }}</p></div>
          <ol class="breadcrumb m-0 small"><li class="breadcrumb-item"><NuxtLink to="/admin">OIA HR</NuxtLink></li><li v-if="route.path !== '/admin'" class="breadcrumb-item active">{{ pageTitle }}</li></ol>
        </div>
      </div>
      <div class="app-content"><div class="container-fluid"><slot /></div></div>
    </main>
    <footer class="app-footer small text-secondary"><strong>OIA HR</strong><span class="mx-1">·</span>{{ t('app.name') }}</footer>
    <button v-if="sidebarOpen" class="admin-sidebar-backdrop d-lg-none" type="button" :aria-label="t('common.close')" @click="sidebarOpen = false" />
  </div>
</template>

<style src="~/assets/css/admin-shell.css"></style>
