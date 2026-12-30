<script setup lang="ts">
// Leave allowances & rules. HR / IT edit; CEO views.
import type { HrSettings } from '#shared/business/types'

definePageMeta({ layout: 'default', roles: ['HR', 'IT', 'CEO'] })

const { t } = useI18n()
const perms = usePermissions()
const apiError = useApiError()
useHead({ title: () => t('nav.settings') })

const { data } = await useFetch<HrSettings>('/api/settings', { key: 'hr-settings' })
const { data: employees } = await useFetch<import('~/composables/types').EmployeeItem[]>('/api/employees', { query: { active: 'true' }, key: 'settings-balance-employees' })
const selectedEmployeeId = ref<number | null>(null)
const { data: selectedEmployee, refresh: refreshEmployee } = await useFetch<any>(
  () => selectedEmployeeId.value ? `/api/employees/${selectedEmployeeId.value}` : '/api/employees/1',
  { key: 'settings-selected-employee', immediate: false, watch: [selectedEmployeeId], onResponseError: () => {} },
)
const visibility = reactive({ annual: true, departure: true })
watch(selectedEmployee, (employee) => {
  if (!employee) return
  visibility.annual = employee.user.showAnnualBalance
  visibility.departure = employee.user.showDepartureBalance
}, { immediate: true })
const form = reactive<HrSettings>({
  sickLeaveDays: 14,
  hourlyLeaveHoursPerMonth: 8,
  weekendDays: [5],
  maxAdvanceInstallments: 6,
  dailyWorkHours: 8,
  monthlyWorkHours: 240,
  breakDurationMinutes: 60,
  lateGraceMinutes: 10,
  overtimeMultiplier: 1.25,
  holidayOvertimeMultiplier: 1.5,
  probationMonths: 3,
  noticeDays: 30,
  endServiceBonusMonthsPerYear: 1,
})
watchEffect(() => data.value && Object.assign(form, data.value, { weekendDays: [...data.value.weekendDays] }))

const DAYS = [6, 0, 1, 2, 3, 4, 5] // Saturday → Friday
const error = ref('')
const saved = ref(false)
const saving = ref(false)
const savingVisibility = ref(false)
const visibilitySaved = ref(false)

function toggleDay(d: number) {
  form.weekendDays = form.weekendDays.includes(d) ? form.weekendDays.filter(x => x !== d) : [...form.weekendDays, d]
}

async function save() {
  error.value = ''
  saved.value = false
  saving.value = true
  try {
    data.value = await $fetch<HrSettings>('/api/settings', {
      method: 'PUT',
      body: { ...form, weekendDays: form.weekendDays },
    })
    await refreshNuxtData('lookups')
    saved.value = true
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    saving.value = false
  }
}

async function saveVisibility() {
  if (!selectedEmployeeId.value) return
  error.value = ''
  visibilitySaved.value = false
  savingVisibility.value = true
  try {
    await $fetch(`/api/employees/${selectedEmployeeId.value}/balance-visibility`, {
      method: 'PATCH',
      body: { showAnnualBalance: visibility.annual, showDepartureBalance: visibility.departure },
    })
    await refreshEmployee()
    await refreshNuxtData('me')
    visibilitySaved.value = true
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    savingVisibility.value = false
  }
}
</script>

<template>
  <div class="admin-settings-page">

    <form class="card space-y-4 p-5" @submit.prevent="save">
      <AlertBox v-if="error">{{ error }}</AlertBox>
      <AlertBox v-if="saved" type="success">{{ t('common.saved') }}</AlertBox>

      <fieldset :disabled="!perms.canManage.value" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="sick">{{ t('settings.sickLeaveDays') }}</label>
            <input id="sick" v-model.number="form.sickLeaveDays" type="number" min="0" class="input" required>
          </div>
          <div>
            <label class="label" for="hourly">{{ t('settings.hourlyLeaveHoursPerMonth') }}</label>
            <input id="hourly" v-model.number="form.hourlyLeaveHoursPerMonth" type="number" min="0" class="input" required>
          </div>
          <div>
            <label class="label" for="inst">{{ t('settings.maxAdvanceInstallments') }}</label>
            <input id="inst" v-model.number="form.maxAdvanceInstallments" type="number" min="1" max="36" class="input" required>
          </div>
        </div>

        <div>
          <span class="label">{{ t('settings.weekendDays') }}</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="d in DAYS"
              :key="d"
              type="button"
              class="chip px-3 py-1.5 text-sm ring-1"
              :class="form.weekendDays.includes(d) ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-300'"
              @click="toggleDay(d)"
            >
              {{ t(`days.${d}`) }}
            </button>
          </div>
          <p class="mt-1.5 text-xs text-slate-500">{{ t('settings.weekendHint') }}</p>
        </div>
      </fieldset>

      <fieldset :disabled="!perms.canManage.value" class="space-y-4 border-t border-slate-100 pt-4">
        <h2 class="font-bold text-slate-900">{{ t('settings.workAndContracts') }}</h2>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label><span class="label">{{ t('settings.dailyWorkHours') }}</span><input v-model.number="form.dailyWorkHours" type="number" min="1" max="24" step="0.25" class="input"></label>
          <label><span class="label">{{ t('settings.monthlyWorkHours') }}</span><input v-model.number="form.monthlyWorkHours" type="number" min="1" max="744" class="input"></label>
          <label><span class="label">{{ t('settings.breakDuration') }}</span><input v-model.number="form.breakDurationMinutes" type="number" min="0" max="720" class="input"></label>
          <label><span class="label">{{ t('settings.lateGrace') }}</span><input v-model.number="form.lateGraceMinutes" type="number" min="0" max="240" class="input"></label>
          <label><span class="label">{{ t('settings.probationMonths') }}</span><input v-model.number="form.probationMonths" type="number" min="0" max="24" class="input"></label>
          <label><span class="label">{{ t('settings.noticeDays') }}</span><input v-model.number="form.noticeDays" type="number" min="0" max="365" class="input"></label>
          <label><span class="label">{{ t('settings.overtimeMultiplier') }}</span><input v-model.number="form.overtimeMultiplier" type="number" min="1" max="5" step="0.05" class="input"></label>
          <label><span class="label">{{ t('settings.holidayOvertimeMultiplier') }}</span><input v-model.number="form.holidayOvertimeMultiplier" type="number" min="1" max="5" step="0.05" class="input"></label>
          <label><span class="label">{{ t('settings.endServiceFactor') }}</span><input v-model.number="form.endServiceBonusMonthsPerYear" type="number" min="0" max="24" step="0.1" class="input"></label>
        </div>
        <p class="text-xs leading-5 text-slate-500">{{ t('settings.endServiceFactorHint') }}</p>
      </fieldset>

      <button v-if="perms.canManage.value" type="submit" class="btn-primary w-full" :disabled="saving">{{ t('common.save') }}</button>
    </form>

    <section class="card mt-5 space-y-4 p-5">
      <div>
        <h2 class="text-lg font-bold text-slate-900">{{ t('settings.employeeBalances') }}</h2>
        <p class="text-sm text-slate-500">{{ t('settings.employeeBalancesHint') }}</p>
      </div>
      <label class="text-sm font-medium text-slate-700">
        {{ t('settings.chooseEmployee') }}
        <select v-model.number="selectedEmployeeId" class="input mt-1">
          <option :value="null">{{ t('settings.chooseEmployee') }}</option>
          <option v-for="employee in employees ?? []" :key="employee.id" :value="employee.id">{{ employee.name }} · {{ employee.phone }}</option>
        </select>
      </label>
      <template v-if="selectedEmployee">
        <div class="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
          <h3 class="text-sm font-bold text-slate-900">{{ t('settings.balanceVisibilityTitle') }}</h3>
          <p class="mt-1 text-xs leading-5 text-slate-500">{{ t('settings.balanceVisibilityHint') }}</p>
          <div class="mt-3 space-y-2">
            <label class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-white px-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200">
              <input v-model="visibility.annual" type="checkbox" class="h-5 w-5 rounded accent-sky-700" :disabled="!perms.canManage.value">
              {{ t('employees.showAnnualBalance') }}
            </label>
            <label class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-white px-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200">
              <input v-model="visibility.departure" type="checkbox" class="h-5 w-5 rounded accent-sky-700" :disabled="!perms.canManage.value">
              {{ t('employees.showDepartureBalance') }}
            </label>
          </div>
          <div v-if="perms.canManage.value" class="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" class="btn-primary" :disabled="savingVisibility" @click="saveVisibility">{{ savingVisibility ? t('common.loading') : t('common.save') }}</button>
            <span v-if="visibilitySaved" role="status" class="text-sm font-medium text-emerald-700">{{ t('common.saved') }}</span>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          <div class="rounded-xl bg-brand-50 p-3"><p class="text-xs text-slate-500">{{ t('subtypes.annual') }}</p><p class="font-bold">{{ selectedEmployee.balances.annual.remaining }} / {{ selectedEmployee.balances.annual.earned }}</p></div>
          <div class="rounded-xl bg-brand-50 p-3"><p class="text-xs text-slate-500">{{ t('subtypes.sick') }}</p><p class="font-bold">{{ selectedEmployee.balances.sick.remaining }} / {{ selectedEmployee.balances.sick.earned }}</p></div>
          <div class="rounded-xl bg-brand-50 p-3"><p class="text-xs text-slate-500">{{ t('departureLedger.hours') }}</p><p class="font-bold">{{ selectedEmployee.balances.departure.remaining }} / {{ selectedEmployee.balances.departure.allowance }}</p></div>
          <div class="rounded-xl bg-brand-50 p-3"><p class="text-xs text-slate-500">{{ t('kinds.HOURLY_LEAVE') }}</p><p class="font-bold">{{ selectedEmployee.balances.hourly.remaining }} / {{ selectedEmployee.balances.hourly.allowance }}</p></div>
        </div>
        <LeaveLedger :employee-id="selectedEmployee.user.id" :can-edit="perms.canManage.value" @saved="refreshEmployee" />
        <DepartureLedger :employee-id="selectedEmployee.user.id" :can-edit="perms.canManage.value" @saved="refreshEmployee" />
      </template>
    </section>
  </div>
</template>
