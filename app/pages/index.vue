<script setup lang="ts">
import type { AnnouncementsResponse, AttendanceItem, AttendanceToday } from '~/composables/types'
import { phonePosition, PhoneLocationFailure } from '~/utils/nativeLocation'

const { t, locale } = useI18n()
const perms = usePermissions()
const { data: me, refresh } = await useMe()
const { data: custodyItems } = await useFetch<{ userId: number, title: string, acceptedAt: string | null, returnedAt: string | null }[]>('/api/custody', { default: () => [] })
const { data: documents } = await useFetch<import('~/composables/types').EmployeeDocumentItem[]>(() => me.value ? `/api/employees/${me.value.user.id}/documents` : '/api/documents', { default: () => [], immediate: Boolean(me.value) })
const pendingCustody = computed(() => custodyItems.value?.filter(item => item.userId === me.value?.user.id && !item.acceptedAt && !item.returnedAt) ?? [])
const pendingSignatures = computed(() => documents.value?.filter(document => document.requiresSignature && !document.signedAt) ?? [])

useHead({ title: () => t('nav.home') })
const now = ref(new Date())
const clockIso = computed(() => now.value.toISOString())
const clockDate = computed(() => new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-JO' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now.value))
let clockTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => { void refresh(); clockTimer = setInterval(() => { now.value = new Date() }, 60_000) })
onBeforeUnmount(() => { if (clockTimer) clearInterval(clockTimer) })

// Pending approvals count for directors / HR / IT
const { data: approvals } = await useFetch<{ requests: unknown[], deductions: unknown[] }>('/api/approvals', {
  immediate: perms.isApprover.value,
})
// Unread announcements (تعاميم): shown on the home page until he opens them
const { data: announcements } = await useFetch<AnnouncementsResponse>('/api/announcements', {
  key: 'home-announcements',
  query: { unread: 1, limit: 3 },
})

// Today's attendance (check in / out is on /attendance)
const { data: attendance, refresh: refreshAttendance } = await useFetch<AttendanceToday>('/api/attendance/today', { key: 'home-attendance' })
const openSince = computed(() => attendance.value?.records.find(r => !r.checkOutAt)?.checkInAt ?? null)
const inApp = useNativeApp()
const apiError = useApiError()
const attendanceBusy = ref(false)
const attendanceError = ref('')
const breakBusy = ref(false)
const breakError = ref('')
const openBreak = computed(() => attendance.value?.records.flatMap(record => record.breaks ?? []).find(item => !item.endedAt) ?? null)

async function quickPunch() {
  if (attendanceBusy.value || !attendance.value) return
  attendanceBusy.value = true
  attendanceError.value = ''
  try {
    if (!inApp) {
      attendanceError.value = t('attendance.appOnly')
      return
    }
    const action = attendance.value.checkedIn ? 'out' : 'in'
    const position = await phonePosition()
    await $fetch<{ action: 'in' | 'out', record: AttendanceItem }>('/api/attendance/punch', {
      method: 'POST',
      body: { action, ...position },
    })
    await refreshAttendance()
  }
  catch (e) {
    if (e instanceof PhoneLocationFailure) attendanceError.value = t(`attendance.locationErrors.${e.code}`)
    else attendanceError.value = apiError(e)
  }
  finally {
    attendanceBusy.value = false
  }
}

async function toggleBreak() {
  if (breakBusy.value || !attendance.value?.checkedIn) return
  breakBusy.value = true
  breakError.value = ''
  try {
    await $fetch('/api/attendance/break', { method: 'POST', body: { action: openBreak.value ? 'end' : 'start' } })
    await refreshAttendance()
  }
  catch (e) { breakError.value = apiError(e) }
  finally { breakBusy.value = false }
}

const pendingCount = computed(() => (approvals.value?.requests.length ?? 0) + (approvals.value?.deductions.length ?? 0))

const tiles = computed(() => {
  const b = me.value?.balances
  const s = me.value?.salary
  return [
    {
      to: '/requests/hourly-leave',
      icon: 'leave',
      title: t('kinds.HOURLY_LEAVE'),
      hint: b && me.value?.user.showDepartureBalance ? t('home.hoursLeft', { n: b.hourly.remaining, total: b.hourly.allowance }) : '',
      color: 'bg-sky-50 text-sky-600',
    },
    {
      to: '/requests/vacation',
      icon: 'vacation',
      title: t('kinds.VACATION'),
      hint: b && me.value?.user.showAnnualBalance ? t('home.daysLeft', { n: b.annual.remaining, total: b.annual.allowance }) : '',
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      to: '/requests/advance',
      icon: 'advance',
      title: t('kinds.ADVANCE'),
      hint: s && s.advances > 0 ? t('home.advanceThisMonth', { amount: formatMoney(s.advances, locale.value) }) : t('home.requestAdvance'),
      color: 'bg-amber-50 text-amber-600',
    },
    {
      to: '/deductions',
      icon: 'deduction',
      title: t('nav.deductions'),
      hint: s && s.deductions > 0 ? formatMoney(s.deductions, locale.value) : t('home.noDeductions'),
      color: 'bg-rose-50 text-rose-600',
    },
    {
      to: '/tasks',
      icon: 'check',
      title: t('nav.tasks'),
      hint: t('tasks.homeHint'),
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      to: '/tickets',
      icon: 'inbox',
      title: t('tickets.title'),
      hint: t('tickets.employeeHint'),
      color: 'bg-sky-50 text-sky-700',
    },
    {
      to: '/announcements',
      icon: 'megaphone',
      title: t('announcements.title'),
      hint: announcements.value?.unread ? t('announcements.unreadCount', { n: announcements.value.unread }) : t('announcements.allRead'),
      color: 'bg-violet-50 text-violet-600',
      badge: announcements.value?.unread ?? 0,
      wide: true,
    },
  ] as { to: string, icon: string, title: string, hint: string, color: string, badge?: number, wide?: boolean }[]
})
</script>

<template>
  <div>
    <section class="relative mb-5 hidden overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-700 via-brand-800 to-[#082c35] px-5 py-6 text-white shadow-[0_18px_45px_rgba(7,48,58,0.2)] sm:mb-6 sm:px-7 sm:py-7 md:block">
      <div aria-hidden="true" class="pointer-events-none absolute -end-12 -top-24 h-64 w-64 rounded-full border-[28px] border-white/5" />
      <div aria-hidden="true" class="pointer-events-none absolute -bottom-28 start-1/3 h-52 w-52 rounded-full bg-brand-400/15 blur-3xl" />
      <div class="relative flex flex-wrap items-end justify-between gap-5">
        <div class="min-w-0">
          <p class="text-sm font-medium text-brand-100/80">{{ t('home.welcome') }}</p>
          <h1 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{{ me?.user.name }}</h1>
          <p v-if="me" class="mt-2 text-sm text-brand-100/75">
            {{ t(`roles.${me.user.role}`) }}<template v-if="me.user.department"> · {{ localName(me.user.department, locale) }}</template><template v-if="me.user.branch"> · {{ localName(me.user.branch, locale) }}</template>
          </p>
        </div>
      </div>
    </section>

    <!-- Approvals waiting for me -->
    <NuxtLink
      v-if="perms.isApprover.value && pendingCount > 0"
      to="/approvals"
      class="mb-4 flex items-center gap-3 rounded-3xl bg-gradient-to-r from-accent-500 to-orange-600 p-4 text-white shadow-lg shadow-orange-900/10 transition hover:-translate-y-0.5 hover:shadow-xl"
    >
      <AppIcon name="inbox" />
      <span class="flex-1 font-semibold">{{ t('home.pendingApprovals', { n: pendingCount }) }}</span>
      <AppIcon name="forward" class="rtl:rotate-180" />
    </NuxtLink>

    <!-- Mobile attendance home action -->
    <section class="mb-4 md:hidden">
      <div class="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-600 via-teal-700 to-indigo-700 px-5 pb-12 pt-5 text-white shadow-lg">
        <div aria-hidden="true" class="pointer-events-none absolute -end-10 -top-16 h-44 w-44 rounded-full border-[22px] border-white/10" />
        <p class="text-xs text-white/75">{{ t('home.welcome') }}</p>
        <h1 class="mt-1 text-xl font-bold">{{ me?.user.name }}</h1>
        <span v-if="me?.user.branch" class="mt-2 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs">{{ localName(me.user.branch, locale) }}</span>
        <p class="mt-1 text-xs text-white/75">{{ clockDate }}</p>
        <p class="mt-2 text-3xl font-bold ltr-nums">{{ formatTime(clockIso) }}</p>
      </div>
      <div class="relative -mt-7 rounded-[1.75rem] bg-white p-4 shadow-lg ring-1 ring-slate-200/70">
        <div class="flex items-center justify-between gap-3 text-sm"><span class="flex items-center gap-2 font-semibold text-slate-700"><AppIcon name="clock" :size="17" />{{ t('attendance.shiftToday') }}</span><span class="rounded-full bg-slate-100 px-3 py-1 text-xs ltr-nums">{{ me?.user.workStartTime || '—' }} – {{ me?.user.workEndTime || '—' }}</span></div>
        <div class="flex justify-center py-4"><button type="button" :disabled="attendanceBusy || !attendance" class="flex h-40 w-40 flex-col items-center justify-center rounded-full border-[5px] text-white transition active:scale-95 disabled:opacity-60" :class="openSince ? 'border-rose-100 bg-gradient-to-br from-rose-500 to-rose-700 shadow-[0_12px_26px_rgba(225,29,72,.28)]' : 'border-emerald-100 bg-gradient-to-br from-emerald-500 to-teal-600 shadow-[0_12px_26px_rgba(13,148,136,.28)]'" @click="quickPunch"><AppIcon name="fingerprint" :size="52" /><span class="mt-2 text-sm font-bold">{{ attendanceBusy ? t('attendance.locating') : openSince ? t('attendance.checkOut') : t('attendance.checkIn') }}</span></button></div>
        <p v-if="attendance?.areas.length" class="text-center text-xs text-slate-500">{{ t('attendance.locationPermissionHint') }}</p>
        <AlertBox v-if="attendanceError" class="mt-3">{{ attendanceError }}</AlertBox>
      </div>
    </section>

    <!-- Attendance -->
    <div class="card group mb-1 hidden items-center gap-3 p-4 transition duration-200 hover:shadow-lg md:flex">
      <div class="flex min-w-0 flex-1 items-center gap-3">
      <span
        class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
        :class="openSince ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'"
      >
        <AppIcon name="clock" :size="26" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block font-bold text-slate-900">{{ t('nav.attendance') }}</span>
        <span class="block text-xs text-slate-500">
          {{ openSince ? t('attendance.checkedInSince', { time: formatTime(openSince) }) : t('attendance.notCheckedIn') }}
        </span>
      </span>
      </div>
      <button
        type="button"
        :disabled="attendanceBusy || !attendance"
        class="rounded-xl px-3 py-2 text-sm font-semibold text-white"
        :class="openSince ? 'bg-rose-600' : 'bg-emerald-600'"
        @click="quickPunch"
      >{{ attendanceBusy ? t('attendance.locating') : openSince ? t('attendance.checkOut') : t('attendance.checkIn') }}</button>
    </div>
    <AlertBox v-if="attendanceError" class="mb-4 hidden md:block">{{ attendanceError }}</AlertBox>
    <div v-if="attendance?.checkedIn" class="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold text-slate-900">{{ t('attendance.shiftToday') }}</p>
        <p class="text-xs text-slate-500 ltr-nums">{{ me?.user.workStartTime || '—' }} – {{ me?.user.workEndTime || '—' }}</p>
      </div>
      <button type="button" class="btn-secondary min-h-10 px-3 py-2 text-xs" :disabled="breakBusy" @click="toggleBreak">
        <LoadingLabel v-if="breakBusy" :label="t('common.loading')" />
        <template v-else>{{ openBreak ? t('attendance.endBreak') : t('attendance.startBreak') }}</template>
      </button>
      <AlertBox v-if="breakError" class="w-full">{{ breakError }}</AlertBox>
    </div>
    <section v-if="pendingCustody.length || pendingSignatures.length" class="mb-4 space-y-2">
      <h2 class="px-1 text-sm font-bold text-slate-800">{{ t('home.actionRequired') }}</h2>
      <NuxtLink v-if="pendingCustody.length" to="/custody" class="flex min-h-16 items-center gap-3 rounded-2xl border border-amber-200 bg-white p-3 shadow-sm"><span class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><AppIcon name="file" /></span><span class="min-w-0 flex-1"><span class="block text-sm font-bold">{{ t('home.custodyPending', { n: pendingCustody.length }) }}</span><span class="block truncate text-xs text-slate-500">{{ pendingCustody[0]?.title }}</span></span><AppIcon name="forward" :size="17" class="text-slate-400 rtl:rotate-180" /></NuxtLink>
      <NuxtLink v-if="pendingSignatures.length" to="/documents" class="flex min-h-16 items-center gap-3 rounded-2xl border border-sky-200 bg-white p-3 shadow-sm"><span class="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><AppIcon name="file" /></span><span class="min-w-0 flex-1"><span class="block text-sm font-bold">{{ t('home.signaturePending', { n: pendingSignatures.length }) }}</span><span class="block truncate text-xs text-slate-500">{{ pendingSignatures[0]?.title }}</span></span><AppIcon name="forward" :size="17" class="text-slate-400 rtl:rotate-180" /></NuxtLink>
    </section>

    <!-- Latest announcements -->
    <section v-if="announcements?.items.length" class="mb-4">
      <div class="mb-2 flex items-center justify-between">
        <h2 class="flex items-center gap-2 font-bold text-slate-900">
          <AppIcon name="megaphone" :size="20" class="text-violet-600" />{{ t('announcements.title') }}
        </h2>
        <NuxtLink to="/announcements" class="text-sm font-semibold text-brand-600">{{ t('announcements.all') }}</NuxtLink>
      </div>
      <div class="space-y-2">
        <NuxtLink
          v-for="a in announcements.items"
          :key="a.id"
          :to="`/announcements#a${a.id}`"
          class="card block border-s-4 border-violet-500 p-4 transition hover:shadow-md"
        >
          <p class="font-semibold text-slate-900">{{ a.title }}</p>
          <p class="mt-1 line-clamp-2 text-sm text-slate-600">{{ a.body }}</p>
          <p class="mt-2 flex items-center gap-1 text-xs text-slate-400">
            {{ a.author.name }} · <span class="ltr-nums">{{ formatDate(a.createdAt) }}</span>
            <span v-if="a.attachment" class="ms-auto inline-flex items-center gap-1 font-semibold text-rose-600"><AppIcon name="paperclip" :size="14" />PDF</span>
          </p>
        </NuxtLink>
      </div>
    </section>

    <!-- Main tiles (the announcements tile is full width on phones) -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <NuxtLink
        v-for="tile in tiles"
        :key="tile.to"
        :to="tile.to"
        class="card group relative flex flex-col justify-between p-4 transition duration-200 hover:-translate-y-1 hover:shadow-lg sm:aspect-auto sm:min-h-36"
        :class="tile.wide ? 'col-span-2 min-h-28 lg:col-span-1' : 'aspect-square'"
      >
        <span class="flex h-12 w-12 items-center justify-center rounded-2xl transition duration-200 group-hover:scale-105" :class="tile.color">
          <AppIcon :name="tile.icon" :size="25" />
        </span>
        <span
          v-if="tile.badge"
          class="absolute end-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-violet-600 px-1.5 text-xs font-bold text-white"
        >{{ tile.badge > 99 ? '99+' : tile.badge }}</span>
        <span>
          <span class="block text-lg font-bold text-slate-900">{{ tile.title }}</span>
          <span class="mt-0.5 block text-xs text-slate-500">{{ tile.hint }}</span>
        </span>
      </NuxtLink>
    </div>

    <!-- This month's salary -->
    <div v-if="me" class="card mt-4 p-5">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="font-bold text-slate-900">{{ t('home.salaryThisMonth') }}</h2>
        <span class="text-sm text-slate-500">{{ formatMonth(me.salary.month, locale) }}</span>
      </div>
      <dl class="space-y-2 text-sm">
        <div class="flex justify-between"><dt class="text-slate-500">{{ t('salary.base') }}</dt><dd class="ltr-nums">{{ formatMoney(me.salary.baseSalary, locale) }}</dd></div>
        <div class="flex justify-between"><dt class="text-slate-500">{{ t('salary.allowances') }}</dt><dd class="ltr-nums">{{ formatMoney(me.salary.allowances, locale) }}</dd></div>
        <div v-for="item in me.salary.allowanceItems" :key="item.id" class="flex justify-between ps-4 text-xs text-slate-500"><dt>{{ locale === 'ar' ? item.nameAr : item.nameEn }}</dt><dd class="ltr-nums">{{ formatMoney(item.amount, locale) }}</dd></div>
        <div class="flex justify-between border-t border-slate-100 pt-2 font-semibold"><dt>{{ t('salary.gross') }}</dt><dd class="ltr-nums">{{ formatMoney(me.salary.grossSalary, locale) }}</dd></div>
        <div class="flex justify-between"><dt class="text-slate-500">{{ t('salary.advances') }}</dt><dd class="ltr-nums text-amber-700">− {{ formatMoney(me.salary.advances, locale) }}</dd></div>
        <template v-if="me.salary.recurring">
          <div class="flex justify-between"><dt class="text-slate-500">{{ t('salary.recurring') }}</dt><dd class="ltr-nums text-rose-700">− {{ formatMoney(me.salary.recurring, locale) }}</dd></div>
          <div v-for="item in me.salary.recurringItems" :key="item.typeId" class="flex justify-between ps-4 text-xs text-slate-400">
            <dt>{{ locale === 'ar' ? item.nameAr : item.nameEn }}</dt><dd class="ltr-nums">{{ formatMoney(item.amount, locale) }}</dd>
          </div>
        </template>
        <div class="flex justify-between"><dt class="text-slate-500">{{ t('salary.deductions') }}</dt><dd class="ltr-nums text-rose-700">− {{ formatMoney(me.salary.deductions, locale) }}</dd></div>
        <div class="flex justify-between border-t border-slate-100 pt-2 text-base font-bold"><dt>{{ t('salary.net') }}</dt><dd class="ltr-nums text-brand-700">{{ formatMoney(me.salary.net, locale) }}</dd></div>
      </dl>
    </div>

    <!-- Vacation balances -->
    <div v-if="me" class="mt-4 grid grid-cols-2 gap-3">
      <div v-if="me.user.showAnnualBalance" class="card p-4">
        <p class="text-xs text-slate-500">{{ t('subtypes.annual') }}</p>
        <p class="mt-1 text-xl font-bold text-slate-900">{{ me.balances.annual.remaining }} <span class="text-sm font-normal text-slate-400">/ {{ me.balances.annual.earned }}</span></p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">{{ t('subtypes.sick') }}</p>
        <p class="mt-1 text-xl font-bold text-slate-900">{{ me.balances.sick.remaining }} <span class="text-sm font-normal text-slate-400">/ {{ me.balances.sick.earned }}</span></p>
      </div>
    </div>
  </div>
</template>
