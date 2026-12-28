<script setup lang="ts">
import type { AnnouncementsResponse, AttendanceItem, AttendanceToday } from '~/composables/types'
import { phonePosition, PhoneLocationFailure } from '~/utils/nativeLocation'

const { t, locale } = useI18n()
const perms = usePermissions()
const { data: me, refresh } = await useMe()

useHead({ title: () => t('nav.home') })
onMounted(() => refresh())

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
    <section class="relative mb-5 overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-700 via-brand-800 to-[#082c35] px-5 py-6 text-white shadow-[0_18px_45px_rgba(7,48,58,0.2)] sm:mb-6 sm:px-7 sm:py-7">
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
        <NuxtLink to="/assistant" class="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-brand-800 shadow-md shadow-black/10 transition hover:-translate-y-0.5 hover:bg-brand-50">
          <AppIcon name="mic" :size="19" />
          {{ t('nav.assistant') }}
        </NuxtLink>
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

    <!-- Attendance -->
    <div class="card group mb-1 flex items-center gap-3 p-4 transition duration-200 hover:shadow-lg">
      <NuxtLink to="/attendance" class="flex min-w-0 flex-1 items-center gap-3">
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
      </NuxtLink>
      <button
        type="button"
        :disabled="attendanceBusy || !attendance"
        class="rounded-xl px-3 py-2 text-sm font-semibold text-white"
        :class="openSince ? 'bg-rose-600' : 'bg-emerald-600'"
        @click="quickPunch"
      >{{ attendanceBusy ? t('attendance.locating') : openSince ? t('attendance.checkOut') : t('attendance.checkIn') }}</button>
    </div>
    <AlertBox v-if="attendanceError" class="mb-4" >{{ attendanceError }}</AlertBox>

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
