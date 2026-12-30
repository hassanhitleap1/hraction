<script setup lang="ts">
// Attendance: check in / out from the app (inside an area set by HR), and the records.
// Employees see theirs; directors their team; HR / IT / CEO everyone.
import type { AttendanceItem, AttendanceToday } from '~/composables/types'

definePageMeta({ layout: false, middleware: 'role-layout' })
const route = useRoute()
const { t, locale } = useI18n()
const { user } = useUserSession()
const perms = usePermissions()
const apiError = useApiError()
const inApp = useNativeApp()
useHead({ title: () => t('nav.attendance') })

// ── Today: check in / check out ─────────────────────────────────────────────
const { data: todayData, refresh: refreshToday } = await useFetch<AttendanceToday>('/api/attendance/today')
const lastOut = computed(() => [...(todayData.value?.records ?? [])].reverse().find(r => r.checkOutAt)?.checkOutAt ?? null)
const openSince = computed(() => todayData.value?.records.find(r => !r.checkOutAt)?.checkInAt ?? null)
const latestTodayRecord = computed(() => todayData.value?.records.at(-1) ?? null)

const punching = ref(false)
const punchError = ref('')
const fakeLocation = ref(false)
const punchDone = ref('')
const currentPoint = ref<{ latitude: number, longitude: number } | null>(null)
const watchingLocation = ref(false)
const locationWatchError = ref('')
let locationWatchId: number | null = null

const nearestWorkArea = computed(() => {
  if (!currentPoint.value || !todayData.value?.areas.length) return null
  const distance = (a: { latitude: number, longitude: number }, b: { latitude: number, longitude: number }) => {
    const rad = (n: number) => n * Math.PI / 180
    const dLat = rad(b.latitude - a.latitude)
    const dLng = rad(b.longitude - a.longitude)
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  }
  return todayData.value.areas.map(area => ({ area, meters: distance(currentPoint.value!, area) })).sort((a, b) => a.meters - b.meters)[0]!
})
const withinWorkArea = computed(() => Boolean(nearestWorkArea.value && nearestWorkArea.value.meters <= nearestWorkArea.value.area.radiusMeters))
const mapStatus = computed(() => {
  if (locationWatchError.value) return locationWatchError.value
  if (!currentPoint.value) return t('attendance.waitingForLocation')
  if (!inApp) return t('attendance.appOnly')
  if (!todayData.value?.areas.length) return t('attendance.noLocations')
  if (withinWorkArea.value && nearestWorkArea.value) return t('attendance.insideWorkArea', { name: nearestWorkArea.value.area.name })
  return t('attendance.outsideWorkArea')
})
const mapDistance = computed(() => nearestWorkArea.value
  ? t('attendance.distanceToWorkArea', { name: nearestWorkArea.value.area.name, distance: Math.round(nearestWorkArea.value.meters) })
  : '')

function startLocationWatch() {
  locationWatchError.value = ''
  if (!navigator.geolocation) {
    locationWatchError.value = t('attendance.locationErrors.NO_LOCATION')
    return
  }
  if (locationWatchId !== null) navigator.geolocation.clearWatch(locationWatchId)
  watchingLocation.value = true
  locationWatchId = navigator.geolocation.watchPosition(
    (position) => {
      currentPoint.value = { latitude: position.coords.latitude, longitude: position.coords.longitude }
      locationWatchError.value = ''
    },
    (error) => {
      watchingLocation.value = false
      locationWatchId = null
      locationWatchError.value = error.code === error.PERMISSION_DENIED
        ? t('attendance.locationErrors.PERMISSION_DENIED')
        : t('attendance.locationErrors.NO_LOCATION')
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 },
  )
}

function stopLocationWatch() {
  if (locationWatchId !== null) navigator.geolocation?.clearWatch(locationWatchId)
  locationWatchId = null
  watchingLocation.value = false
}
onBeforeUnmount(stopLocationWatch)

async function punch(action: 'in' | 'out') {
  punchError.value = ''
  punchDone.value = ''
  fakeLocation.value = false
  punching.value = true
  try {
    const position = await phonePosition()
    const res = await $fetch<{ action: 'in' | 'out', record: AttendanceItem }>('/api/attendance/punch', {
      method: 'POST',
      body: { action, ...position },
    })
    const time = formatTime(action === 'in' ? res.record.checkInAt : res.record.checkOutAt)
    punchDone.value = t(action === 'in' ? 'attendance.checkedInOk' : 'attendance.checkedOutOk', { time })
    await Promise.all([refreshToday(), refresh()])
  }
  catch (e) {
    if (e instanceof PhoneLocationFailure) {
      punchError.value = t(`attendance.locationErrors.${e.code}`)
    }
    else if ((e as { data?: { data?: { code?: string } } })?.data?.data?.code === 'fake_location') {
      fakeLocation.value = true
    }
    else {
      punchError.value = apiError(e)
      await refreshToday() // e.g. checked in from another phone meanwhile
    }
  }
  finally {
    punching.value = false
  }
}

// ── Records ─────────────────────────────────────────────────────────────────
const filters = reactive({
  scope: (perms.hasTeam.value && (route.query.scope === 'team' || (route.query.scope !== 'mine' && perms.canViewAll.value)) ? 'team' : 'mine') as 'mine' | 'team',
  from: `${thisMonth()}-01`,
  to: today(),
  search: '',
})
const query = computed(() => ({
  scope: filters.scope,
  ...(filters.from ? { from: filters.from } : {}),
  ...(filters.to ? { to: filters.to } : {}),
}))
const { data: items, refresh, pending } = await useFetch<AttendanceItem[]>('/api/attendance', { query })
const reportMonth = ref(thisMonth())
interface LateReportEntry { date: string, checkInAt: string, minutesLate: number }
interface LateReportEmployee {
  user: { id: number, name: string, photoUrl: string | null }
  workStartTime: string
  lateCount: number
  totalMinutesLate: number
  lateEntries: LateReportEntry[]
}
interface LateReportData {
  month: string
  employees: LateReportEmployee[]
  missingSchedule: { id: number, name: string, photoUrl: string | null }[]
}
const { data: lateReport, pending: reportPending } = await useFetch<LateReportData>('/api/attendance/late-report', {
  query: computed(() => ({ month: reportMonth.value })),
  immediate: perms.canManage.value,
})
const lateEmployees = computed(() => (lateReport.value?.employees ?? []).filter(e => e.lateCount > 0))

const shown = computed(() => {
  const q = filters.search.trim().toLowerCase()
  const list = items.value ?? []
  return filters.scope === 'team' && q ? list.filter(r => r.user?.name.toLowerCase().includes(q)) : list
})
const byDate = computed(() => {
  const groups = new Map<string, AttendanceItem[]>()
  for (const r of shown.value) groups.set(r.date, [...(groups.get(r.date) ?? []), r])
  return [...groups.entries()]
})
const totalMinutes = computed(() => shown.value.reduce((a, r) => a + (r.minutes ?? 0), 0))

const duration = (minutes: number | null) =>
  minutes === null ? '' : t('attendance.duration', { h: Math.floor(minutes / 60), m: minutes % 60 })
const mapLink = (p: { latitude: number, longitude: number } | null) =>
  p ? `https://www.google.com/maps?q=${p.latitude},${p.longitude}` : null
</script>

<template>
  <div>
    <PageHeader :title="t('nav.attendance')" back="/" />

    <!-- Today -->
    <section class="card mb-4 p-5">
      <div class="mb-4 flex items-center gap-3">
        <span
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
          :class="todayData?.checkedIn ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'"
        >
          <AppIcon name="clock" :size="26" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-xs text-slate-500">{{ t('attendance.today') }} · <span class="ltr-nums">{{ formatDate(todayData?.date) }}</span></p>
          <p class="font-semibold text-slate-900">
            <template v-if="openSince">{{ t('attendance.checkedInSince', { time: formatTime(openSince) }) }}</template>
            <template v-else-if="lastOut">{{ t('attendance.doneToday', { time: formatTime(lastOut) }) }}</template>
            <template v-else>{{ t('attendance.notCheckedIn') }}</template>
          </p>
        </div>
      </div>

      <p v-if="todayData?.areas.length" class="-mt-2 mb-4 flex items-center gap-1.5 text-xs text-slate-500">
        <AppIcon name="pin" :size="14" class="shrink-0 text-teal-600" />{{ t('attendance.yourAreas', { names: todayData.areas.map(area => area.name).join(locale === 'ar' ? '، ' : ', ') }) }}
      </p>

      <!-- Fake GPS warning -->
      <div v-if="fakeLocation" role="alert" class="mb-4 flex gap-3 rounded-xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-300">
        <AppIcon name="warning" :size="26" class="shrink-0 text-amber-600" />
        <div>
          <p class="font-bold">{{ t('attendance.fakeTitle') }}</p>
          <p class="mt-1 text-sm">{{ t('attendance.fakeBody') }}</p>
        </div>
      </div>
      <AlertBox v-if="punchError" class="mb-4">{{ punchError }}</AlertBox>
      <AlertBox v-if="punchDone" type="success" class="mb-4">{{ punchDone }}</AlertBox>

      <div v-if="todayData" class="mb-4 overflow-hidden rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm font-semibold text-slate-800">{{ t('attendance.todayLocations') }}</p>
          <button type="button" class="btn-secondary min-h-10 px-3 py-2 text-xs" @click="watchingLocation ? stopLocationWatch() : startLocationWatch()">
            <AppIcon :name="watchingLocation ? 'close' : 'pin'" :size="16" />{{ watchingLocation ? t('attendance.stopLocation') : t('attendance.showMyLocation') }}
          </button>
          <div class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-full bg-blue-600" />{{ t('attendance.myLocation') }}</span>
            <span v-if="todayData.areas.length" class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-full bg-sky-600" />{{ t('attendance.workArea') }}</span>
            <span v-if="latestTodayRecord?.checkInPoint" class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-full bg-emerald-600" />{{ t('attendance.in') }}</span>
            <span v-if="latestTodayRecord?.checkOutPoint" class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-full bg-rose-600" />{{ t('attendance.out') }}</span>
          </div>
        </div>
        <p v-if="nearestWorkArea" class="mb-1 text-xs font-medium" :class="nearestWorkArea.meters <= nearestWorkArea.area.radiusMeters ? 'text-emerald-700' : 'text-slate-600'">
          {{ nearestWorkArea.meters <= nearestWorkArea.area.radiusMeters ? t('attendance.insideWorkArea', { name: nearestWorkArea.area.name }) : t('attendance.distanceToWorkArea', { name: nearestWorkArea.area.name, distance: Math.round(nearestWorkArea.meters) }) }}
        </p>
        <p v-if="locationWatchError" role="alert" class="mb-2 text-xs text-rose-700">{{ locationWatchError }}</p>
        <AttendanceRecordMap
          :check-in="latestTodayRecord?.checkInPoint ?? null"
          :check-out="latestTodayRecord?.checkOutPoint ?? null"
          :areas="todayData.areas"
          :current-point="currentPoint"
          :person-image="user?.photoUrl ?? null"
          :can-punch="inApp && withinWorkArea"
          :punch-label="t(todayData.checkedIn ? 'attendance.checkOut' : 'attendance.checkIn')"
          :punching="punching"
          :status-label="mapStatus"
          :proximity-label="mapDistance"
          @punch="punch(todayData.checkedIn ? 'out' : 'in')"
          @request-location="startLocationWatch"
        />
      </div>

      <AlertBox v-if="!inApp" type="info">{{ t('attendance.appOnly') }}</AlertBox>
      <AlertBox v-else-if="todayData && !todayData.areas.length" type="info">{{ t('attendance.noLocations') }}</AlertBox>
      <template v-else>
      <p v-if="todayData" class="mb-3 text-center text-xs text-slate-500">{{ t('attendance.locationPermissionHint') }}</p>
      <button
        type="button"
        class="flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold text-white shadow-sm disabled:opacity-70"
        :class="todayData?.checkedIn ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'"
        :disabled="punching || !todayData"
        @click="punch(todayData?.checkedIn ? 'out' : 'in')"
      >
        <AppIcon :name="punching ? 'pin' : todayData?.checkedIn ? 'logout' : 'check'" :class="{ 'animate-pulse': punching }" />
        <template v-if="punching">{{ t('attendance.locating') }}</template>
        <template v-else>{{ todayData?.checkedIn ? t('attendance.checkOut') : t('attendance.checkIn') }}</template>
      </button>
      </template>
    </section>

    <!-- Records -->
    <div v-if="perms.hasTeam.value" class="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1">
      <button type="button" class="tab" :class="{ 'tab-active': filters.scope === 'mine' }" @click="filters.scope = 'mine'">{{ t('requests.mine') }}</button>
      <button type="button" class="tab" :class="{ 'tab-active': filters.scope === 'team' }" @click="filters.scope = 'team'">
        {{ perms.canViewAll.value ? t('requests.everyone') : t('requests.team') }}
      </button>
    </div>

    <div v-if="perms.hasTeam.value" class="card mb-4 grid grid-cols-2 gap-3 p-4">
      <div>
        <label class="label" for="from">{{ t('common.from') }}</label>
        <input id="from" v-model="filters.from" type="date" class="input">
      </div>
      <div>
        <label class="label" for="to">{{ t('common.to') }}</label>
        <input id="to" v-model="filters.to" type="date" class="input">
      </div>
      <div v-if="filters.scope === 'team'" class="col-span-2">
        <label class="label" for="search">{{ t('attendance.searchName') }}</label>
        <input id="search" v-model="filters.search" type="search" class="input">
      </div>
    </div>

    <section v-if="perms.canManage.value && filters.scope === 'team'" class="card mb-4 p-4 sm:p-5">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="font-bold text-slate-900">{{ t('attendance.lateReport') }}</h2>
          <p class="mt-1 text-xs text-slate-500">{{ t('attendance.lateReportHint') }}</p>
        </div>
        <label class="min-w-40">
          <span class="label">{{ t('common.month') }}</span>
          <input v-model="reportMonth" type="month" class="input ltr-nums">
        </label>
      </div>
      <p v-if="lateReport?.missingSchedule.length" class="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {{ t('attendance.missingWorkStart', { names: lateReport.missingSchedule.map(e => e.name).join(locale === 'ar' ? '، ' : ', ') }) }}
      </p>
      <p v-else-if="lateReport && !reportPending" class="mb-3 text-xs text-emerald-700">{{ t('attendance.noMissingWorkStart') }}</p>
      <LoadingState v-if="reportPending && !lateReport" :label="t('common.loading')" />
      <EmptyState v-else-if="!lateEmployees.length" icon="clock" :text="t('attendance.noLateEmployees')" />
      <div v-else class="divide-y divide-slate-100">
        <details v-for="employee in lateEmployees" :key="employee.user.id" class="py-3 first:pt-0 last:pb-0">
          <summary class="flex cursor-pointer list-none items-center gap-3">
            <UserAvatar :name="employee.user.name" :src="employee.user.photoUrl" :size="36" />
            <span class="min-w-0 flex-1 truncate font-semibold text-slate-900">{{ employee.user.name }}</span>
            <span class="text-end text-xs text-slate-600">
              <span class="block font-semibold text-amber-700">{{ t('attendance.lateDays') }}: <span class="ltr-nums">{{ employee.lateCount }}</span></span>
              <span>{{ t('attendance.totalMinutesLate') }}: <span class="ltr-nums">{{ employee.totalMinutesLate }}</span></span>
            </span>
            <AppIcon name="forward" :size="16" class="text-slate-400 rtl:rotate-90" />
          </summary>
          <ul class="mt-3 space-y-2 border-s border-slate-200 ps-4 text-sm">
            <li v-for="entry in employee.lateEntries" :key="entry.date" class="flex flex-wrap justify-between gap-2">
              <span class="ltr-nums">{{ formatDate(entry.date) }} · {{ formatTime(entry.checkInAt) }}</span>
              <span class="font-semibold text-amber-700">{{ t('attendance.lateBy', { minutes: entry.minutesLate }) }}</span>
            </li>
          </ul>
        </details>
      </div>
    </section>

    <div v-if="shown.length && filters.scope === 'mine'" class="mb-3 flex items-center justify-between px-1 text-sm">
      <span class="text-slate-500">{{ t('attendance.totalHours') }}</span>
      <span class="ltr-nums font-bold text-brand-700">{{ duration(totalMinutes) }}</span>
    </div>

    <LoadingState v-if="pending && !items" :label="t('common.loading')" />
    <EmptyState v-else-if="!shown.length" icon="clock" :text="t('attendance.empty')" />
    <div v-else class="space-y-4">
      <section v-for="[date, rows] in byDate" :key="date">
        <h2 class="ltr-nums mb-2 px-1 text-sm font-semibold text-slate-500">{{ formatDate(date) }}</h2>
        <div class="space-y-2">
          <div v-for="r in rows" :key="r.id" class="card p-4">
            <div v-if="filters.scope === 'team' && r.user" class="mb-3 flex items-center gap-3">
              <UserAvatar :name="r.user.name" :src="r.user.photoUrl" :size="36" />
              <div class="min-w-0">
                <p class="truncate font-semibold">{{ r.user.name }}</p>
                <p class="truncate text-xs text-slate-500">
                  {{ localName(r.user.department, locale) }}<template v-if="r.user.branch"> · {{ localName(r.user.branch, locale) }}</template>
                </p>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p class="text-xs text-slate-500">{{ t('attendance.in') }}</p>
                <p class="ltr-nums font-bold text-emerald-700">{{ formatTime(r.checkInAt) }}</p>
              </div>
              <div>
                <p class="text-xs text-slate-500">{{ t('attendance.out') }}</p>
                <p v-if="r.checkOutAt" class="ltr-nums font-bold text-rose-700">{{ formatTime(r.checkOutAt) }}</p>
                <p v-else class="text-xs font-semibold text-amber-600">{{ t('attendance.open') }}</p>
              </div>
              <div class="text-end">
                <p class="text-xs text-slate-500">{{ t('attendance.totalHours') }}</p>
                <p class="ltr-nums font-semibold text-slate-700">{{ duration(r.minutes) || '—' }}</p>
              </div>
            </div>
            <p v-if="r.checkInLocation || filters.scope === 'team'" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span v-if="r.checkInLocation" class="inline-flex items-center gap-1"><AppIcon name="pin" :size="14" />{{ r.checkInLocation }}</span>
              <template v-if="filters.scope === 'team'">
                <a :href="mapLink(r.checkInPoint)!" target="_blank" rel="noopener" class="font-semibold text-brand-600">{{ t('attendance.in') }} · {{ t('attendance.viewOnMap') }}</a>
                <a v-if="r.checkOutPoint" :href="mapLink(r.checkOutPoint)!" target="_blank" rel="noopener" class="font-semibold text-brand-600">{{ t('attendance.out') }} · {{ t('attendance.viewOnMap') }}</a>
              </template>
            </p>
            <AttendanceRecordMap v-if="r.checkInPoint || r.checkOutPoint" :check-in="r.checkInPoint" :check-out="r.checkOutPoint" />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
