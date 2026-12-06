<script setup lang="ts">
// The attendance areas one employee may check in / out from.
// HR / IT / CEO tick the areas and save; everyone else who can see him just reads them.
import type { AttendanceLocationItem } from '~/composables/types'

const props = defineProps<{ employeeId: number, canEdit: boolean }>()

const { t } = useI18n()
const apiError = useApiError()

const { data: mine, refresh } = await useFetch<AttendanceLocationItem[]>(
  () => `/api/employees/${props.employeeId}/attendance-locations`,
  { key: `employee-areas-${props.employeeId}`, default: () => [] },
)
const { data: all } = await useFetch<AttendanceLocationItem[]>('/api/attendance-locations', {
  key: 'attendance-locations',
  default: () => [],
  immediate: props.canEdit,
})

const picked = ref<number[]>([])
watch(mine, () => (picked.value = (mine.value ?? []).map(a => a.id)), { immediate: true })
const toggle = (id: number) =>
  (picked.value = picked.value.includes(id) ? picked.value.filter(x => x !== id) : [...picked.value, id])

const error = ref('')
const message = ref('')
const saving = ref(false)

async function save() {
  error.value = ''
  message.value = ''
  saving.value = true
  try {
    mine.value = await $fetch<AttendanceLocationItem[]>(`/api/employees/${props.employeeId}/attendance-locations`, {
      method: 'PUT',
      body: { locationIds: picked.value },
    })
    await refreshNuxtData('attendance-locations')
    message.value = t('attendance.employeeAreas.saved')
  }
  catch (e) {
    error.value = apiError(e)
    await refresh()
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="card p-4">
    <h3 class="mb-1 flex items-center gap-2 font-bold text-slate-900">
      <AppIcon name="pin" :size="18" class="text-teal-600" />{{ t('attendance.employeeAreas.title') }}
    </h3>
    <p class="mb-3 text-xs text-slate-500">{{ t('attendance.employeeAreas.hint') }}</p>

    <AlertBox v-if="error" class="mb-3">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success" class="mb-3">{{ message }}</AlertBox>

    <!-- Read only -->
    <template v-if="!canEdit">
      <p v-if="!mine?.length" class="text-sm font-medium text-amber-700">{{ t('attendance.employeeAreas.none') }}</p>
      <ul v-else class="flex flex-wrap gap-2">
        <li v-for="a in mine" :key="a.id" class="chip bg-teal-50 px-3 py-1 text-sm text-teal-800 ring-1 ring-teal-200">
          {{ a.name }}<span v-if="!a.isActive" class="ms-1 text-xs text-slate-400">({{ t('attendance.employeeAreas.inactive') }})</span>
        </li>
      </ul>
    </template>

    <!-- HR / IT / CEO -->
    <form v-else class="space-y-3" @submit.prevent="save">
      <p v-if="!all?.length" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {{ t('attendance.employeeAreas.noAreasDefined') }}
        <NuxtLink to="/admin/attendance-locations" class="font-semibold underline">{{ t('nav.attendanceLocations') }}</NuxtLink>
      </p>
      <template v-else>
        <p v-if="!picked.length" class="text-sm font-medium text-amber-700">{{ t('attendance.employeeAreas.none') }}</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="a in all"
            :key="a.id"
            type="button"
            class="chip inline-flex items-center gap-1 px-3 py-1.5 text-sm ring-1"
            :class="picked.includes(a.id) ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-600 ring-slate-300'"
            :aria-pressed="picked.includes(a.id)"
            @click="toggle(a.id)"
          >
            <AppIcon v-if="picked.includes(a.id)" name="check" :size="14" />
            {{ a.name }}<span v-if="!a.isActive" class="text-xs opacity-70">({{ t('attendance.employeeAreas.inactive') }})</span>
          </button>
        </div>
        <button type="submit" class="btn-primary w-full" :disabled="saving">{{ t('attendance.employeeAreas.save') }}</button>
      </template>
    </form>
  </div>
</template>
