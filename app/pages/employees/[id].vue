<script setup lang="ts">
// One employee: profile, balances, salary, quick links — and the edit form for HR / IT.
// /employees/new opens the same form empty (add employee).
import type { Balance } from '~/composables/useMe'
import type { EmployeeItem, LookupsResponse } from '~/composables/types'
import { accruedLeaveDays, annualLeaveEntitlement, parseDateOnly } from '#shared/business/calc'

definePageMeta({ layout: 'default', roles: ['DIRECTOR', 'HR', 'IT', 'CEO'] })

const route = useRoute()
const { t, locale } = useI18n()
const perms = usePermissions()
const apiError = useApiError()

const isNew = route.params.id === 'new'
if (isNew && !perms.canManage.value) await navigateTo('/employees')

interface EmployeeDetails {
  user: EmployeeItem
  balances: { annual: Balance, sick: Balance, hourly: Balance, departure: Balance }
  salary: { month: string, baseSalary: number, allowances: number, allowanceItems: { id: number, typeId: number, nameAr: string, nameEn: string, amount: number }[], grossSalary: number, advances: number, deductions: number, recurring: number, net: number }
}

const { data: lookups } = await useFetch<LookupsResponse>('/api/lookups', { key: 'lookups' })
interface AllowanceType { id: number, nameAr: string, nameEn: string, defaultAmount: number }
const { data: allowanceTypes, refresh: refreshAllowanceTypes } = await useFetch<AllowanceType[]>('/api/allowance-types', { key: 'allowance-types', immediate: perms.canManage.value })
const { data: details, refresh, error: loadError } = await useFetch<EmployeeDetails>(`/api/employees/${route.params.id}`, {
  immediate: !isNew,
})
if (loadError.value) throw createError({ statusCode: 404, statusMessage: 'Not found' })

useHead({ title: () => (isNew ? t('employees.add') : details.value?.user.name ?? '') })

const editing = ref(isNew)
const form = reactive({
  name: '',
  phone: '',
  email: '',
  smtpHost: '',
  smtpPort: null as number | null,
  smtpUsername: '',
  smtpPassword: '',
  smtpSecure: true,
  position: '',
  role: 'EMPLOYEE' as EmployeeItem['role'],
  company: 'Action Group' as EmployeeItem['company'],
  departmentId: null as number | null,
  branchId: null as number | null,
  nationalId: '',
  baseSalary: 0,
  socialSecuritySalary: null as number | null,
  socialSecurityEmployerShare: null as number | null,
  socialSecurityEmployeeShare: null as number | null,
  socialSecurityContribution: null as number | null,
  dependentCount: 0,
  dependentContribution: null as number | null,
  dependentEmployeeShare: null as number | null,
  hasContract: false,
  contractDetails: '',
  allowances: [] as { typeId: number, amount: number }[],
  hireDate: '',
  isActive: true,
  sickLeaveDays: null as number | null,
  showAnnualBalance: true,
  showDepartureBalance: true,
  // Weekly days off: null = company setting
  weekendDays: null as number[] | null,
  workStartTime: '',
  workEndTime: '',
  // Optional: HR / IT type the password (empty = phone number for new / unchanged for existing)
  password: '',
  mustChangePassword: true,
})
const showPassword = ref(false)
// While true, the sick-leave input shows the default and is saved as "use default".
// Typing in it turns it off (his own number is then saved as typed).
// Annual leave is never typed: it is calculated from the hire date (14 days, 21 after more than 5 years).
const sickAuto = ref(true)

function fillForm() {
  const u = details.value?.user
  if (!u) return
  Object.assign(form, {
    name: u.name,
    phone: u.phone,
    email: u.email ?? '',
    smtpHost: u.smtpHost ?? '',
    smtpPort: u.smtpPort,
    smtpUsername: u.smtpUsername ?? '',
    smtpPassword: '',
    smtpSecure: u.smtpSecure,
    position: u.position ?? '',
    role: u.role,
    company: u.company,
    departmentId: u.departmentId,
    branchId: u.branchId,
    nationalId: u.nationalId ?? '',
    baseSalary: u.baseSalary,
    socialSecuritySalary: u.socialSecuritySalary,
    socialSecurityEmployerShare: u.socialSecurityEmployerShare,
    socialSecurityEmployeeShare: u.socialSecurityEmployeeShare,
    socialSecurityContribution: u.socialSecurityContribution,
    dependentCount: u.dependentCount,
    dependentContribution: u.dependentContribution,
    dependentEmployeeShare: u.dependentEmployeeShare,
    hasContract: u.hasContract,
    contractDetails: u.contractDetails ?? '',
    allowances: [],
    hireDate: u.hireDate ?? '',
    isActive: u.isActive,
    sickLeaveDays: u.sickLeaveDays,
    showAnnualBalance: u.showAnnualBalance,
    showDepartureBalance: u.showDepartureBalance,
    weekendDays: u.weekendDays ? [...u.weekendDays] : null,
    workStartTime: u.workStartTime ?? '',
    workEndTime: u.workEndTime ?? '',
    password: '',
    mustChangePassword: true,
  })
  sickAuto.value = u.sickLeaveDays === null
}
fillForm()

// Balance from the hire date: annual = days earned so far (14 or 21 / 12 / 30 per day), sick = the full yearly days.
const balancePreview = computed(() => {
  const hire = form.hireDate ? parseDateOnly(form.hireDate) : null
  const defaults = lookups.value?.defaults
  if (!hire || !defaults) return null
  const sickYearly = !sickAuto.value && (form.sickLeaveDays as unknown) !== '' && form.sickLeaveDays !== null ? Number(form.sickLeaveDays) : defaults.sickLeaveDays
  const now = new Date()
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const endOfYear = new Date(Date.UTC(now.getFullYear(), 11, 31))
  return {
    // 14 days, or 21 after more than 5 years of service
    annualYearly: annualLeaveEntitlement(hire, today),
    // Whole-year entitlement from the hire date (hired on Jan 1 = the full yearly days)
    annualYear: accruedLeaveDays(hire, endOfYear),
    // Earned so far this year (without last year's carry-over)
    annualNow: accruedLeaveDays(hire, today),
    sick: sickYearly,
  }
})

// Real balance for the typed hire date: carried over + earned so far − leave already taken (vacations + departures).
// New employee: nothing taken or carried yet, so it is just what he earned so far.
const serverPreview = ref<{ annual: Balance } | null>(null)
let previewTimer: ReturnType<typeof setTimeout> | undefined
watch(() => form.hireDate, (hireDate) => {
  clearTimeout(previewTimer)
  if (isNew || !hireDate || !parseDateOnly(hireDate)) {
    serverPreview.value = null
    return
  }
  previewTimer = setTimeout(async () => {
    try {
      serverPreview.value = await $fetch<{ annual: Balance }>(`/api/employees/${route.params.id}/balance-preview`, { query: { hireDate } })
    }
    catch {
      serverPreview.value = null
    }
  }, 300)
}, { immediate: true })
const annualAvailable = computed(() => {
  const p = balancePreview.value
  if (!p) return null
  const b = serverPreview.value?.annual
  return b
    ? { carryOver: b.carryOver, earned: p.annualNow, used: b.used, remaining: b.remaining }
    : { carryOver: 0, earned: p.annualNow, used: 0, remaining: p.annualNow }
})

// Put the calculated balance inside the inputs when the hire date is entered / changed
watch(() => [form.hireDate, balancePreview.value?.sick] as const, () => {
  const p = balancePreview.value
  if (!p) return
  if (sickAuto.value) form.sickLeaveDays = p.sick
}, { immediate: true })

const department = computed(() => lookups.value?.departments.find(d => d.id === form.departmentId))

// Weekly days off (Saturday → Friday). Default = the company setting (admin settings page).
const DAYS = [6, 0, 1, 2, 3, 4, 5]
const useCompanyDays = computed({
  get: () => form.weekendDays === null,
  set: (v: boolean) => (form.weekendDays = v ? null : [5]),
})
function toggleDay(d: number) {
  const days = form.weekendDays ?? []
  form.weekendDays = days.includes(d) ? days.filter(x => x !== d) : [...days, d]
}
const daysLabel = (days: number[] | null) =>
  days === null
    ? t('employees.companyDaysOff')
    : days.length
      ? DAYS.filter(d => days.includes(d)).map(d => t(`days.${d}`)).join('، ')
      : t('employees.noDaysOff')

const error = ref('')
const message = ref('')
const saving = ref(false)

async function save() {
  error.value = ''
  message.value = ''
  saving.value = true
  const { password, mustChangePassword, ...fields } = form
  const body = {
    ...fields,
    ...(isNew ? { allowances: form.allowances.filter(item => item.typeId > 0 && item.amount > 0) } : {}),
    ...(password ? { password, mustChangePassword } : {}),
    email: form.email || null,
    position: form.position || null,
    hireDate: form.hireDate || null,
    baseSalary: Number(form.baseSalary),
    nationalId: form.nationalId || null,
    socialSecuritySalary: form.socialSecuritySalary === null || (form.socialSecuritySalary as unknown) === '' ? null : Number(form.socialSecuritySalary),
    socialSecurityEmployerShare: form.socialSecurityEmployerShare === null || (form.socialSecurityEmployerShare as unknown) === '' ? null : Number(form.socialSecurityEmployerShare),
    socialSecurityEmployeeShare: form.socialSecurityEmployeeShare === null || (form.socialSecurityEmployeeShare as unknown) === '' ? null : Number(form.socialSecurityEmployeeShare),
    socialSecurityContribution: form.socialSecurityContribution === null || (form.socialSecurityContribution as unknown) === '' ? null : Number(form.socialSecurityContribution),
    dependentCount: Number(form.dependentCount) || 0,
    dependentContribution: form.dependentContribution === null || (form.dependentContribution as unknown) === '' ? null : Number(form.dependentContribution),
    dependentEmployeeShare: form.dependentEmployeeShare === null || (form.dependentEmployeeShare as unknown) === '' ? null : Number(form.dependentEmployeeShare),
    contractDetails: form.contractDetails || null,
    sickLeaveDays: sickAuto.value || form.sickLeaveDays === null || (form.sickLeaveDays as unknown) === '' ? null : Number(form.sickLeaveDays),
  }
  try {
    if (isNew) {
      const created = await $fetch<EmployeeItem>('/api/employees', { method: 'POST', body })
      await navigateTo(`/employees/${created.id}`)
      return
    }
    await $fetch(`/api/employees/${route.params.id}`, { method: 'PATCH', body })
    await refresh()
    await refreshAllowanceTypes()
    fillForm()
    editing.value = false
    message.value = t('common.saved')
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    saving.value = false
  }
}

// HR / IT / CEO: log in as this employee (not as another admin, not as themselves)
const { user: sessionUser, session } = useUserSession()
const canLoginAs = computed(() => {
  const u = details.value?.user
  return !!u && perms.canManage.value && !session.value?.impersonator
    && u.id !== sessionUser.value?.id && u.isActive && u.role !== 'HR' && u.role !== 'IT' && u.role !== 'CEO'
})
const loggingInAs = ref(false)

async function loginAs() {
  if (!details.value || !confirm(t('impersonate.confirm', { name: details.value.user.name }))) return
  loggingInAs.value = true
  try {
    await $fetch(`/api/employees/${route.params.id}/impersonate`, { method: 'POST' })
    // Full reload so no data from the HR account stays cached on the page
    window.location.href = '/'
  }
  catch (e) {
    error.value = apiError(e)
    loggingInAs.value = false
  }
}

async function resetPassword() {
  if (!confirm(t('employees.confirmReset'))) return
  try {
    await $fetch(`/api/employees/${route.params.id}/reset-password`, { method: 'POST' })
    message.value = t('employees.resetDone')
  }
  catch (e) {
    error.value = apiError(e)
  }
}
</script>

<template>
  <div class="admin-employee-detail space-y-4">
    <div v-if="!isNew && perms.canManage.value && !editing" class="admin-detail-actions">
      <button type="button" class="btn btn-outline-secondary" @click="editing = true"><i class="bi bi-pencil me-1" />{{ t('common.edit') }}</button>
    </div>

    <AlertBox v-if="error">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success">{{ message }}</AlertBox>

    <!-- View -->
    <template v-if="details && !editing">
      <div class="card flex items-center gap-4 p-5">
        <UserAvatar :name="details.user.name" :src="details.user.photoUrl" :size="64" />
        <div class="min-w-0">
          <p class="text-lg font-bold text-slate-900">{{ details.user.name }}</p>
          <p class="text-sm text-slate-500">{{ details.user.position || '—' }} · {{ t(`roles.${details.user.role}`) }}</p>
          <p class="text-sm text-slate-500">
            {{ localName(details.user.department, locale) }}<template v-if="details.user.branch"> · {{ localName(details.user.branch, locale) }}</template>
          </p>
        </div>
      </div>

      <p class="px-1 text-sm text-slate-500">{{ details.user.company }}</p>
      <dl class="card divide-y divide-slate-100 text-sm">
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.phone') }}</dt><dd class="ltr-nums">{{ details.user.phone }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.email') }}</dt><dd>{{ details.user.email || '—' }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.hireDate') }}</dt><dd class="ltr-nums">{{ formatDate(details.user.hireDate) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.socialSecurityEmployerShare') }}</dt><dd class="ltr-nums">{{ details.user.socialSecurityEmployerShare === null ? '—' : formatMoney(details.user.socialSecurityEmployerShare, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.socialSecurityEmployeeShare') }}</dt><dd class="ltr-nums">{{ details.user.socialSecurityEmployeeShare === null ? '—' : formatMoney(details.user.socialSecurityEmployeeShare, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.socialSecurityContribution') }}</dt><dd class="ltr-nums">{{ details.user.socialSecurityContribution === null ? '—' : formatMoney(details.user.socialSecurityContribution, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.dependentCount') }}</dt><dd class="ltr-nums">{{ details.user.dependentCount }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.dependentContribution') }}</dt><dd class="ltr-nums">{{ details.user.dependentContribution === null ? '—' : formatMoney(details.user.dependentContribution, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.dependentEmployeeShare') }}</dt><dd class="ltr-nums">{{ details.user.dependentEmployeeShare === null ? '—' : formatMoney(details.user.dependentEmployeeShare, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('profile.contract') }}</dt><dd>{{ details.user.hasContract ? t('profile.contractExists') : t('profile.noContract') }}</dd></div>
        <div v-if="details.user.contractDetails" class="flex justify-between gap-4 p-4"><dt class="text-slate-500">{{ t('profile.contractDetails') }}</dt><dd class="text-end">{{ details.user.contractDetails }}</dd></div>
        <div class="flex justify-between gap-4 p-4"><dt class="text-slate-500">{{ t('employees.daysOff') }}</dt><dd class="text-end">{{ daysLabel(details.user.weekendDays) }}</dd></div>
        <div class="flex justify-between gap-4 p-4"><dt class="text-slate-500">{{ t('employees.workStartTime') }}</dt><dd class="ltr-nums">{{ details.user.workStartTime || t('employees.workStartTimeMissing') }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('salary.base') }}</dt><dd class="ltr-nums">{{ formatMoney(details.user.baseSalary, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('salary.allowances') }}</dt><dd class="ltr-nums">{{ formatMoney(details.salary.allowances, locale) }}</dd></div>
        <div v-for="item in details.salary.allowanceItems" :key="item.id" class="flex justify-between px-4 pb-3 text-xs text-slate-500"><dt>{{ locale === 'ar' ? item.nameAr : item.nameEn }}</dt><dd class="ltr-nums">{{ formatMoney(item.amount, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="font-semibold">{{ t('salary.gross') }}</dt><dd class="ltr-nums font-semibold">{{ formatMoney(details.salary.grossSalary, locale) }}</dd></div>
        <div class="flex justify-between p-4"><dt class="text-slate-500">{{ t('salary.netThisMonth') }}</dt><dd class="ltr-nums font-bold text-brand-700">{{ formatMoney(details.salary.net, locale) }}</dd></div>
      </dl>

      <RecurringDeductions :employee-id="details.user.id" :can-edit="perms.canManage.value" @saved="refresh" />
      <EmployeeAllowances :employee-id="details.user.id" :can-edit="perms.canManage.value" @saved="refresh" />

      <EmployeeAttendanceAreas :employee-id="details.user.id" :can-edit="perms.canManage.value" />

      <div class="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        <div class="card p-3"><p class="text-xs text-slate-500">{{ t('subtypes.annual') }}</p><p class="mt-1 font-bold">{{ details.balances.annual.remaining }}/{{ details.balances.annual.earned }}</p></div>
        <div class="card p-3"><p class="text-xs text-slate-500">{{ t('subtypes.sick') }}</p><p class="mt-1 font-bold">{{ details.balances.sick.remaining }}/{{ details.balances.sick.earned }}</p></div>
        <div class="card p-3"><p class="text-xs text-slate-500">{{ t('departureLedger.hours') }}</p><p class="mt-1 font-bold">{{ details.balances.departure.remaining }}/{{ details.balances.departure.allowance }}</p></div>
        <div class="card p-3"><p class="text-xs text-slate-500">{{ t('kinds.HOURLY_LEAVE') }} · {{ t('subtypes.annual') }}</p><p class="mt-1 font-bold">{{ details.balances.hourly.remaining }}/{{ details.balances.hourly.allowance }}</p></div>
      </div>

      <LeaveLedger :employee-id="details.user.id" :can-edit="perms.canManage.value" @saved="refresh" />
      <DepartureLedger :employee-id="details.user.id" :can-edit="perms.canManage.value" />

      <div class="card divide-y divide-slate-100 text-sm font-medium">
        <NuxtLink v-for="k in (['hourly-leave', 'vacation', 'advance'] as const)" :key="k" :to="`/requests/${k}?scope=team&userId=${details.user.id}`" class="flex items-center justify-between p-4 hover:bg-slate-50">
          {{ t(`kinds.${KIND_BY_SLUG[k]}_plural`) }}<AppIcon name="forward" :size="18" class="text-slate-300 rtl:rotate-180" />
        </NuxtLink>
        <NuxtLink v-if="perms.canRecordDeductions.value" :to="`/deductions/new?userId=${details.user.id}`" class="flex items-center justify-between p-4 text-rose-700 hover:bg-rose-50">
          {{ t('deductions.new') }}<AppIcon name="forward" :size="18" class="rtl:rotate-180" />
        </NuxtLink>
      </div>

      <EmployeeDocuments v-if="perms.canManage.value" :user-id="details.user.id" can-edit />

      <button v-if="canLoginAs" type="button" class="btn-primary w-full" :disabled="loggingInAs" @click="loginAs">
        <LoadingLabel v-if="loggingInAs" :label="t('common.loading')" />
        <template v-else><AppIcon name="user" :size="18" />{{ t('impersonate.button') }}</template>
      </button>

      <button v-if="perms.canManage.value" type="button" class="btn-secondary w-full" @click="resetPassword">
        <AppIcon name="lock" :size="18" />{{ t('employees.resetPassword') }}
      </button>
    </template>

    <!-- Edit / add form (HR / IT) -->
    <form v-if="editing" class="card grid gap-4 p-5 sm:grid-cols-2" @submit.prevent="save">
      <div class="sm:col-span-2">
        <label class="label" for="name">{{ t('profile.name') }}</label>
        <input id="name" v-model="form.name" class="input" required>
      </div>
      <div>
        <label class="label" for="phone">{{ t('profile.phone') }}</label>
        <input id="phone" v-model="form.phone" class="input" type="tel" dir="ltr" placeholder="07XXXXXXXX" required>
      </div>
      <div>
        <label class="label" for="password">{{ t('employees.password') }}</label>
        <div class="relative">
          <input
            id="password"
            v-model="form.password"
            class="input pe-16"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="new-password"
            dir="ltr"
          >
          <button type="button" class="absolute inset-y-0 end-0 px-3 text-xs font-semibold text-brand-600" @click="showPassword = !showPassword">
            {{ showPassword ? t('login.hide') : t('login.show') }}
          </button>
        </div>
        <p class="mt-1.5 text-xs text-slate-500">
          {{ isNew ? t('employees.passwordHintNew') : t('employees.passwordHintEdit') }} {{ t('register.passwordRules') }}
        </p>
      </div>
      <label v-if="form.password" class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input v-model="form.mustChangePassword" type="checkbox" class="h-5 w-5 rounded accent-brand-600">
        {{ t('employees.mustChangePassword') }}
      </label>
      <div>
        <label class="label" for="email">{{ t('profile.email') }}</label>
        <input id="email" v-model="form.email" class="input" type="email" dir="ltr">
      </div>
      <fieldset class="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2">
        <legend class="px-1 text-sm font-semibold text-slate-700">إعدادات إرسال البريد (SMTP)</legend>
        <label><span class="label">SMTP Host</span><input v-model="form.smtpHost" class="input" dir="ltr" placeholder="smtp.example.com"></label>
        <label><span class="label">SMTP Port</span><input v-model.number="form.smtpPort" class="input" type="number" min="1" max="65535" dir="ltr"></label>
        <label><span class="label">SMTP Username</span><input v-model="form.smtpUsername" class="input" dir="ltr" autocomplete="off"></label>
        <label><span class="label">SMTP Password</span><input v-model="form.smtpPassword" class="input" type="password" dir="ltr" autocomplete="new-password" :placeholder="details?.user.smtpConfigured ? 'اتركها فارغة للإبقاء على كلمة المرور الحالية' : ''"></label>
        <label class="flex items-center gap-2 text-sm"><input v-model="form.smtpSecure" type="checkbox" class="h-4 w-4 accent-brand-600"> اتصال TLS آمن (عادةً المنفذ 465)</label>
      </fieldset>
      <div>
        <label class="label" for="position">{{ t('profile.position') }}</label>
        <input id="position" v-model="form.position" class="input">
      </div>
      <div>
        <label class="label" for="company">{{ t('profile.company') }}</label>
        <select id="company" v-model="form.company" class="input">
          <option value="Action Group">Action Group</option>
          <option value="Mobile Seven Circle">Mobile Seven Circle</option>
          <option value="Cedar">Cedar</option>
        </select>
      </div>
      <div>
        <label class="label" for="role">{{ t('employees.role') }}</label>
        <select id="role" v-model="form.role" class="input">
          <option v-for="r in lookups?.roles" :key="r.code" :value="r.code">{{ localName(r, locale) }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="department">{{ t('employees.department') }}</label>
        <select id="department" v-model="form.departmentId" class="input" @change="form.branchId = null">
          <option :value="null">—</option>
          <option v-for="d in lookups?.departments" :key="d.id" :value="d.id">{{ localName(d, locale) }}</option>
        </select>
      </div>
      <div v-if="department?.hasBranches">
        <label class="label" for="branch">{{ t('employees.branch') }}</label>
        <select id="branch" v-model="form.branchId" class="input">
          <option :value="null">{{ form.role === 'DIRECTOR' ? t('employees.allBranches') : '—' }}</option>
          <option v-for="b in department.branches" :key="b.id" :value="b.id">{{ localName(b, locale) }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="salary">{{ t('salary.base') }}</label>
        <input id="salary" v-model.number="form.baseSalary" class="input" type="number" min="0" step="0.001" required>
      </div>
      <div>
        <label class="label" for="nationalId">{{ t('employees.nationalId') }}</label>
        <input id="nationalId" v-model.trim="form.nationalId" class="input ltr-nums" type="text" inputmode="numeric" maxlength="20" autocomplete="off">
      </div>
      <div>
        <label class="label" for="socialSecuritySalary">{{ t('employees.socialSecuritySalary') }}</label>
        <input id="socialSecuritySalary" v-model.number="form.socialSecuritySalary" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <div>
        <label class="label" for="socialSecurityEmployerShare">{{ t('profile.socialSecurityEmployerShare') }}</label>
        <input id="socialSecurityEmployerShare" v-model.number="form.socialSecurityEmployerShare" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <div>
        <label class="label" for="socialSecurityEmployeeShare">{{ t('profile.socialSecurityEmployeeShare') }}</label>
        <input id="socialSecurityEmployeeShare" v-model.number="form.socialSecurityEmployeeShare" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <div>
        <label class="label" for="socialSecurityContribution">{{ t('profile.socialSecurityContribution') }}</label>
        <input id="socialSecurityContribution" v-model.number="form.socialSecurityContribution" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <div>
        <label class="label" for="dependentCount">{{ t('profile.dependentCount') }}</label>
        <input id="dependentCount" v-model.number="form.dependentCount" class="input ltr-nums" type="number" min="0" step="1">
      </div>
      <div>
        <label class="label" for="dependentContribution">{{ t('profile.dependentContribution') }}</label>
        <input id="dependentContribution" v-model.number="form.dependentContribution" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <div>
        <label class="label" for="dependentEmployeeShare">{{ t('profile.dependentEmployeeShare') }}</label>
        <input id="dependentEmployeeShare" v-model.number="form.dependentEmployeeShare" class="input ltr-nums" type="number" min="0" step="0.001">
      </div>
      <label class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input v-model="form.hasContract" type="checkbox" class="h-5 w-5 rounded accent-brand-600">
        {{ t('profile.contractExists') }}
      </label>
      <div v-if="form.hasContract" class="sm:col-span-2">
        <label class="label" for="contractDetails">{{ t('profile.contractDetails') }}</label>
        <textarea id="contractDetails" v-model.trim="form.contractDetails" class="input min-h-24" rows="3" />
      </div>
      <div v-if="isNew" class="space-y-3 sm:col-span-2">
        <div><p class="label">{{ t('allowances.title') }}</p><p class="text-xs text-slate-500">{{ t('allowances.hint') }}</p></div>
        <p v-if="!allowanceTypes?.length" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{{ t('allowances.defineTypesFirst') }} <NuxtLink to="/admin/allowance-types" class="font-semibold underline">{{ t('allowances.manageTypes') }}</NuxtLink></p>
        <div v-for="(item, index) in form.allowances" :key="index" class="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
          <label class="min-w-0 text-xs text-slate-500">{{ t('allowances.name') }}<select v-model.number="item.typeId" class="input mt-1" required><option :value="0" disabled>{{ t('common.choose') }}</option><option v-for="type in allowanceTypes" :key="type.id" :value="type.id">{{ locale === 'ar' ? type.nameAr : type.nameEn }}</option></select></label>
          <label class="text-xs text-slate-500">{{ t('allowances.amount') }}<input v-model.number="item.amount" class="input mt-1 ltr-nums" type="number" min="0" step="0.001"></label>
          <button type="button" class="btn-ghost px-2" :aria-label="t('allowances.remove')" @click="form.allowances.splice(index, 1)"><AppIcon name="close" :size="18" /></button>
        </div>
        <p class="text-end text-sm font-semibold">{{ t('salary.gross') }}: {{ formatMoney(Number(form.baseSalary) + form.allowances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), locale) }}</p>
        <button v-if="allowanceTypes?.length" type="button" class="btn-secondary w-full" @click="form.allowances.push({ typeId: 0, amount: 0 })">{{ t('allowances.add') }}</button>
      </div>
      <div>
        <label class="label" for="hireDate">{{ t('profile.hireDate') }}</label>
        <input id="hireDate" v-model="form.hireDate" class="input" type="date">
      </div>
      <div v-if="balancePreview" class="rounded-xl bg-brand-50 p-3 text-sm ring-1 ring-brand-100 sm:col-span-2">
        <p class="font-semibold text-slate-800">{{ t('employees.balancePreview') }}</p>
        <p class="mt-1 text-slate-700">
          {{ t('subtypes.annual') }}: <b class="ltr-nums">{{ balancePreview.annualYearly }}</b> {{ t('employees.daysPerYear') }}
          · <b class="ltr-nums">{{ balancePreview.annualYear }}</b> {{ t('employees.daysThisYear') }}
          · {{ t('subtypes.sick') }}: <b class="ltr-nums">{{ balancePreview.sick }}</b>
        </p>
        <div v-if="annualAvailable" class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="rounded-lg bg-white p-2 ring-1 ring-brand-100">
            <p class="text-xs text-slate-500">{{ t('employees.carriedOver') }}</p>
            <p class="font-semibold ltr-nums">{{ annualAvailable.carryOver }}</p>
          </div>
          <div class="rounded-lg bg-white p-2 ring-1 ring-brand-100">
            <p class="text-xs text-slate-500">{{ t('employees.earnedSoFar') }}</p>
            <p class="font-semibold ltr-nums">{{ annualAvailable.earned }}</p>
          </div>
          <div class="rounded-lg bg-white p-2 ring-1 ring-brand-100">
            <p class="text-xs text-slate-500">{{ t('employees.takenSoFar') }}</p>
            <p class="font-semibold ltr-nums">{{ annualAvailable.used }}</p>
          </div>
          <div class="rounded-lg bg-brand-600 p-2 text-white">
            <p class="text-xs opacity-90">{{ t('employees.availableNow') }}</p>
            <p class="text-lg font-bold ltr-nums">{{ annualAvailable.remaining }}</p>
          </div>
        </div>
        <p class="mt-1 text-xs text-slate-500">{{ t('employees.balancePreviewHint') }}</p>
      </div>
      <div>
        <label class="label" for="sick">{{ t('employees.sickOverride') }}</label>
        <input id="sick" v-model.number="form.sickLeaveDays" class="input" type="number" min="0" step="any" @input="sickAuto = false" :placeholder="t('employees.useDefault')">
      </div>
      <div class="space-y-2 sm:col-span-2">
        <label class="flex items-center gap-2 text-sm font-medium"><input v-model="form.showAnnualBalance" type="checkbox" class="h-5 w-5 rounded accent-brand-600">{{ t('employees.showAnnualBalance') }}</label>
        <label class="flex items-center gap-2 text-sm font-medium"><input v-model="form.showDepartureBalance" type="checkbox" class="h-5 w-5 rounded accent-brand-600">{{ t('employees.showDepartureBalance') }}</label>
      </div>
      <div>
        <label class="label" for="workStartTime">{{ t('employees.workStartTime') }}</label>
        <input id="workStartTime" v-model="form.workStartTime" class="input ltr-nums" type="time">
        <p class="mt-1.5 text-xs text-slate-500">{{ t('employees.workStartTimeHint') }}</p>
      </div>
      <div>
        <label class="label" for="workEndTime">{{ t('employees.workEndTime') }}</label>
        <input id="workEndTime" v-model="form.workEndTime" class="input ltr-nums" type="time">
        <p class="mt-1.5 text-xs text-slate-500">{{ t('employees.workEndTimeHint') }}</p>
      </div>
      <div class="sm:col-span-2">
        <span class="label">{{ t('employees.daysOff') }}</span>
        <label class="mb-2 flex items-center gap-2 text-sm">
          <input v-model="useCompanyDays" type="checkbox" class="h-5 w-5 rounded accent-brand-600">
          {{ t('employees.useCompanyDaysOff') }}
        </label>
        <div v-if="!useCompanyDays" class="flex flex-wrap gap-2">
          <button
            v-for="d in DAYS"
            :key="d"
            type="button"
            class="chip px-3 py-1.5 text-sm ring-1"
            :class="form.weekendDays?.includes(d) ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-300'"
            :aria-pressed="form.weekendDays?.includes(d) ?? false"
            @click="toggleDay(d)"
          >
            {{ t(`days.${d}`) }}
          </button>
        </div>
        <p class="mt-1.5 text-xs text-slate-500">{{ t('employees.daysOffHint') }}</p>
      </div>
      <label v-if="!isNew" class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
        <input v-model="form.isActive" type="checkbox" class="h-5 w-5 rounded accent-brand-600">
        {{ t('employees.active') }}
      </label>
      <div class="flex gap-3 sm:col-span-2">
        <button type="submit" class="btn-primary flex-1" :disabled="saving">
          <LoadingLabel v-if="saving" :label="t('common.loading')" />
          <template v-else>{{ t('common.save') }}</template>
        </button>
        <button v-if="!isNew" type="button" class="btn-secondary" @click="editing = false; fillForm()">{{ t('common.cancel') }}</button>
      </div>
    </form>

    <!-- Same card while editing the employee -->
    <RecurringDeductions v-if="editing && !isNew && details" :employee-id="details.user.id" :can-edit="perms.canManage.value" @saved="refresh" />
    <EmployeeAllowances v-if="editing && !isNew && details" :employee-id="details.user.id" :can-edit="perms.canManage.value" @saved="refresh" />
    <AllowanceTypesManager v-if="editing && !isNew && details && perms.canManage.value" />
  </div>
</template>
