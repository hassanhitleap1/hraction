<script setup lang="ts">
import type { EmployeeItem, RequestItem, AttendanceItem } from '~/composables/types'
definePageMeta({ layout: 'admin', roles: ['DIRECTOR', 'HR', 'IT', 'CEO'] })
const { t, locale } = useI18n()
useHead({ title: () => t('adminDashboard.title') })
const day = today()
const month = thisMonth()
const [{ data: employees }, { data: attendance }, { data: requests }, { data: payroll }, { data: tasks }] = await Promise.all([
  useFetch<EmployeeItem[]>('/api/employees', { query: { active: 'true' }, default: () => [] }),
  useFetch<AttendanceItem[]>('/api/attendance', { query: { scope: 'team', from: day, to: day }, default: () => [] }),
  useFetch<RequestItem[]>('/api/requests', { query: { scope: 'team', status: 'PENDING' }, default: () => [] }),
  useFetch<{ totals: { net: number }, rows: unknown[] }>('/api/payroll', { query: { month }, default: () => ({ totals: { net: 0 }, rows: [] }) }),
  useFetch<{ id: number, title: string, status: string, dueDate: string | null, assignee: { name: string } }[]>('/api/tasks', { default: () => [] }),
])
const present = computed(() => new Set((attendance.value ?? []).map(row => row.user?.id).filter(Boolean)).size)
const pendingTasks = computed(() => (tasks.value ?? []).filter(task => task.status !== 'DONE').slice(0, 6))
const latestRequests = computed(() => (requests.value ?? []).slice(0, 6))
const stats = computed(() => [
  { label: t('adminDashboard.employees'), value: employees.value?.length ?? 0, icon: 'users', tone: 'text-bg-primary' },
  { label: t('adminDashboard.presentToday'), value: present.value, icon: 'clock', tone: 'text-bg-success' },
  { label: t('adminDashboard.pendingRequests'), value: requests.value?.length ?? 0, icon: 'inbox', tone: 'text-bg-warning' },
  { label: t('adminDashboard.payroll'), value: formatMoney(payroll.value?.totals.net ?? 0, locale.value), icon: 'money', tone: 'text-bg-danger' },
])
</script>

<template>
  <div class="row g-3 g-xl-4">
    <div class="col-12"><p class="text-secondary mb-1">{{ t('adminDashboard.subtitle') }}</p></div>
    <section v-for="stat in stats" :key="stat.label" class="col-12 col-sm-6 col-xl-3">
      <article class="small-box h-100" :class="stat.tone">
        <div class="inner"><p class="mb-1">{{ stat.label }}</p><h3 class="mb-0 ltr-nums">{{ stat.value }}</h3></div>
        <div class="small-box-icon"><AppIcon :name="stat.icon" :size="42" /></div>
        <NuxtLink :to="stat.icon === 'users' ? '/employees' : stat.icon === 'clock' ? '/attendance' : stat.icon === 'inbox' ? '/approvals' : '/admin/payroll'" class="small-box-footer">{{ t('adminDashboard.viewAll') }} <i class="bi bi-arrow-left-short" /></NuxtLink>
      </article>
    </section>

    <section class="col-12 col-xl-6">
      <article class="card h-100">
        <header class="card-header"><h2 class="card-title fw-semibold">{{ t('adminDashboard.pendingRequests') }}</h2><div class="card-tools"><NuxtLink to="/approvals" class="btn btn-tool" :aria-label="t('adminDashboard.viewAll')"><i class="bi bi-box-arrow-up-left" /></NuxtLink></div></header>
        <div v-if="latestRequests.length" class="card-body p-0"><RequestCard v-for="request in latestRequests" :key="request.id" :request="request" show-user /></div>
        <div v-else class="card-body text-center text-secondary py-5">{{ t('requests.empty') }}</div>
        <footer class="card-footer"><NuxtLink to="/approvals" class="btn btn-sm btn-primary">{{ t('adminDashboard.viewAll') }}</NuxtLink></footer>
      </article>
    </section>

    <section class="col-12 col-xl-6">
      <article class="card h-100">
        <header class="card-header"><h2 class="card-title fw-semibold">{{ t('adminDashboard.activeTasks') }}</h2><div class="card-tools"><NuxtLink to="/tasks" class="btn btn-tool" :aria-label="t('adminDashboard.viewAll')"><i class="bi bi-box-arrow-up-left" /></NuxtLink></div></header>
        <div v-if="pendingTasks.length" class="list-group list-group-flush">
          <NuxtLink v-for="task in pendingTasks" :key="task.id" to="/tasks" class="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3">
            <span class="admin-task-status" :class="task.status === 'IN_PROGRESS' ? 'is-active' : 'is-waiting'" aria-hidden="true"><i class="bi" :class="task.status === 'IN_PROGRESS' ? 'bi-play-fill' : 'bi-circle'" /></span>
            <span class="min-w-0 flex-grow-1"><span class="d-block fw-semibold text-truncate">{{ task.title }}</span><span class="small text-secondary">{{ task.assignee.name }}</span></span>
            <span v-if="task.dueDate" class="small text-secondary ltr-nums">{{ formatDate(task.dueDate) }}</span>
          </NuxtLink>
        </div>
        <div v-else class="card-body text-center text-secondary py-5">{{ t('tasks.empty') }}</div>
        <footer class="card-footer"><NuxtLink to="/tasks" class="btn btn-sm btn-primary">{{ t('adminDashboard.viewAll') }}</NuxtLink></footer>
      </article>
    </section>

    <section class="col-12">
      <div class="row g-3">
        <div v-for="item in [{ to: '/employees', icon: 'bi-people', label: t('nav.employees') }, { to: '/attendance', icon: 'bi-calendar-check', label: t('nav.attendance') }, { to: '/admin/payroll', icon: 'bi-wallet2', label: t('nav.payroll') }, { to: '/admin/settings', icon: 'bi-gear', label: t('nav.settings') }]" :key="item.to" class="col-6 col-lg-3">
          <NuxtLink :to="item.to" class="info-box text-decoration-none"><span class="info-box-icon text-bg-primary"><i class="bi" :class="item.icon" /></span><span class="info-box-content"><span class="info-box-text">{{ item.label }}</span><span class="info-box-number">{{ t('adminDashboard.viewAll') }} <i class="bi bi-arrow-left-short" /></span></span></NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>
