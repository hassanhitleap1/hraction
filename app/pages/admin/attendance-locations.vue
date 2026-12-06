<script setup lang="ts">
// Attendance areas: where employees may check in / out, and which employees belong to each one. HR / IT / CEO.
import type { AttendanceLocationItem, UserSummary } from '~/composables/types'
import { MAX_RADIUS_METERS, MIN_RADIUS_METERS } from '#shared/business/attendance'

definePageMeta({ roles: ['HR', 'IT', 'CEO'] })

const { t, locale } = useI18n()
const apiError = useApiError()
const inApp = useNativeApp()
useHead({ title: () => t('nav.attendanceLocations') })

const { data: areas, refresh } = await useFetch<AttendanceLocationItem[]>('/api/attendance-locations', { key: 'attendance-locations', default: () => [] })
const { data: employees } = await useFetch<UserSummary[]>('/api/employees', { default: () => [] })

interface Form {
  id: number | null
  name: string
  latitude: number | null
  longitude: number | null
  radiusMeters: number
  isActive: boolean
  userIds: number[]
}
const form = ref<Form | null>(null)
const error = ref('')
const saving = ref(false)
const locating = ref(false)

function startAdd() {
  error.value = ''
  employeeSearch.value = ''
  form.value = { id: null, name: '', latitude: null, longitude: null, radiusMeters: 100, isActive: true, userIds: [] }
}
function startEdit(a: AttendanceLocationItem) {
  error.value = ''
  employeeSearch.value = ''
  form.value = { ...a, userIds: [...a.userIds] }
}

// Employees of the area being edited
const employeeSearch = ref('')
const shownEmployees = computed(() => {
  const q = employeeSearch.value.trim().toLowerCase()
  const list = employees.value ?? []
  return q ? list.filter(e => e.name.toLowerCase().includes(q)) : list
})
function toggleEmployee(id: number) {
  const f = form.value
  if (!f) return
  f.userIds = f.userIds.includes(id) ? f.userIds.filter(x => x !== id) : [...f.userIds, id]
}
function selectShown(on: boolean) {
  const f = form.value
  if (!f) return
  const ids = shownEmployees.value.map(e => e.id)
  f.userIds = on ? [...new Set([...f.userIds, ...ids])] : f.userIds.filter(x => !ids.includes(x))
}

function pick(p: { latitude: number, longitude: number }) {
  if (form.value) Object.assign(form.value, p)
}

async function useMyLocation() {
  if (!form.value) return
  error.value = ''
  locating.value = true
  try {
    if (inApp) {
      const p = await phonePosition()
      pick({ latitude: +p.latitude.toFixed(6), longitude: +p.longitude.toFixed(6) })
    }
    else {
      const p = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000 }))
      pick({ latitude: +p.coords.latitude.toFixed(6), longitude: +p.coords.longitude.toFixed(6) })
    }
  }
  catch {
    error.value = t('attendance.areas.locationFailed')
  }
  finally {
    locating.value = false
  }
}

async function save() {
  const f = form.value
  if (!f) return
  if (f.latitude === null || f.longitude === null) {
    error.value = t('attendance.areas.tapMap')
    return
  }
  error.value = ''
  saving.value = true
  try {
    const body = {
      name: f.name,
      latitude: f.latitude,
      longitude: f.longitude,
      radiusMeters: Math.round(Number(f.radiusMeters)),
      isActive: f.isActive,
      userIds: f.userIds,
    }
    await $fetch(f.id ? `/api/attendance-locations/${f.id}` : '/api/attendance-locations', {
      method: f.id ? 'PATCH' : 'POST',
      body,
    })
    form.value = null
    await refresh()
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    saving.value = false
  }
}

async function remove(a: AttendanceLocationItem) {
  if (!confirm(t('attendance.areas.confirmDelete'))) return
  try {
    await $fetch(`/api/attendance-locations/${a.id}`, { method: 'DELETE' })
    if (form.value?.id === a.id) form.value = null
    await refresh()
  }
  catch (e) {
    error.value = apiError(e)
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <PageHeader :title="t('attendance.areas.title')" :subtitle="t('attendance.areas.hint')" back="/" />

    <div class="card mb-4 p-3">
      <ClientOnly>
        <AttendanceAreaMap :areas="areas ?? []" :editing="form" @pick="pick" />
      </ClientOnly>
    </div>

    <AlertBox v-if="error" class="mb-4">{{ error }}</AlertBox>

    <!-- Add / edit -->
    <form v-if="form" class="card mb-4 space-y-4 p-5" @submit.prevent="save">
      <h2 class="font-bold text-slate-900">{{ form.id ? t('attendance.areas.edit') : t('attendance.areas.add') }}</h2>
      <p v-if="form.latitude === null" class="flex items-center gap-2 text-sm text-slate-600">
        <AppIcon name="pin" :size="18" class="text-rose-600" />{{ t('attendance.areas.tapMap') }}
      </p>
      <p v-else class="ltr-nums text-xs text-slate-500" dir="ltr">{{ form.latitude }}, {{ form.longitude }}</p>

      <button type="button" class="btn-secondary w-full" :disabled="locating" @click="useMyLocation">
        <AppIcon name="pin" :size="18" :class="{ 'animate-pulse': locating }" />
        {{ locating ? t('attendance.locating') : t('attendance.areas.useMyLocation') }}
      </button>

      <div>
        <label class="label" for="aname">{{ t('attendance.areas.name') }}</label>
        <input id="aname" v-model="form.name" type="text" maxlength="100" class="input" required>
      </div>
      <div>
        <label class="label" for="aradius">{{ t('attendance.areas.radius') }}: <span class="ltr-nums">{{ form.radiusMeters }}</span></label>
        <input id="aradius" v-model.number="form.radiusMeters" type="range" :min="MIN_RADIUS_METERS" max="1000" step="10" class="w-full accent-rose-600">
        <input v-model.number="form.radiusMeters" type="number" :min="MIN_RADIUS_METERS" :max="MAX_RADIUS_METERS" class="input mt-2" required>
      </div>
      <label class="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input v-model="form.isActive" type="checkbox" class="h-4 w-4 accent-brand-600">
        {{ t('attendance.areas.active') }}
      </label>

      <!-- Employees who check in here -->
      <div>
        <div class="mb-1.5 flex items-center justify-between gap-2">
          <span class="label mb-0">{{ t('attendance.areas.employees') }}</span>
          <span class="ltr-nums text-xs font-semibold text-teal-700">{{ t('attendance.areas.employeesCount', { n: form.userIds.length }) }}</span>
        </div>
        <input v-model="employeeSearch" type="search" class="input mb-2" :placeholder="t('attendance.areas.searchEmployee')" :aria-label="t('attendance.areas.searchEmployee')">
        <div class="mb-2 flex gap-2 text-xs">
          <button type="button" class="font-semibold text-brand-600" @click="selectShown(true)">{{ t('attendance.areas.selectShown') }}</button>
          <span class="text-slate-300">|</span>
          <button type="button" class="font-semibold text-slate-500" @click="selectShown(false)">{{ t('attendance.areas.clearShown') }}</button>
        </div>
        <ul class="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200">
          <li v-for="e in shownEmployees" :key="e.id">
            <label class="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
              <input type="checkbox" class="h-4 w-4 accent-teal-600" :checked="form.userIds.includes(e.id)" @change="toggleEmployee(e.id)">
              <UserAvatar :name="e.name" :src="e.photoUrl" :size="28" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-slate-800">{{ e.name }}</span>
                <span class="block truncate text-xs text-slate-500">{{ localName(e.department, locale) }}<template v-if="e.branch"> · {{ localName(e.branch, locale) }}</template></span>
              </span>
            </label>
          </li>
        </ul>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button type="submit" class="btn-primary" :disabled="saving">{{ t('common.save') }}</button>
        <button type="button" class="btn-secondary" @click="form = null">{{ t('common.cancel') }}</button>
      </div>
    </form>

    <button v-else type="button" class="btn-primary mb-4 w-full" @click="startAdd">
      <AppIcon name="plus" :size="18" />{{ t('attendance.areas.add') }}
    </button>

    <!-- List -->
    <EmptyState v-if="!areas?.length" icon="pin" :text="t('attendance.areas.empty')" />
    <div v-else class="space-y-2">
      <div v-for="a in areas" :key="a.id" class="card flex items-center gap-3 p-4">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" :class="a.isActive ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-400'">
          <AppIcon name="pin" :size="20" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold text-slate-900">{{ a.name }}</p>
          <p class="text-xs text-slate-500">
            <span class="ltr-nums">{{ a.radiusMeters }}</span> m ·
            <span class="ltr-nums">{{ t('attendance.areas.employeesCount', { n: a.userIds.length }) }}</span> ·
            <span :class="a.isActive ? 'text-teal-700' : 'text-slate-400'">{{ a.isActive ? t('attendance.areas.active') : t('attendance.areas.inactive') }}</span>
          </p>
          <p v-if="!a.userIds.length" class="mt-1 text-xs font-medium text-amber-700">{{ t('attendance.areas.noEmployeesYet') }}</p>
        </div>
        <button type="button" class="rounded-lg p-2 text-slate-500 hover:bg-slate-100" :aria-label="t('common.edit')" @click="startEdit(a)">
          <AppIcon name="settings" :size="18" />
        </button>
        <button type="button" class="rounded-lg p-2 text-rose-500 hover:bg-rose-50" :aria-label="t('common.delete')" @click="remove(a)">
          <AppIcon name="trash" :size="18" />
        </button>
      </div>
    </div>
  </div>
</template>
