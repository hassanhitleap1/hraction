<script setup lang="ts">
// Salaries of a month: base − advance installments − deductions = net.
// Directors see their team; HR / IT / CEO see everyone and can pay each employee individually.
import type { LookupsResponse, UserSummary } from '~/composables/types'

definePageMeta({ layout: 'default', roles: ['DIRECTOR', 'HR', 'IT', 'CEO'] })

const { t, locale } = useI18n()
const perms = usePermissions()
const apiError = useApiError()
useHead({ title: () => t('nav.payroll') })

interface Row { user: UserSummary, baseSalary: number, allowances: number, grossSalary: number, overtimeHours: number, overtimeAmount: number, signedAt: string | null, advances: number, deductions: number, recurring: number, net: number, paid: boolean, paidAt: string | null, paymentAmount: number | null }
interface Payroll {
  month: string
  rows: Row[]
  totals: { baseSalary: number, allowances: number, grossSalary: number, advances: number, deductions: number, recurring: number, net: number }
  recurringByType: { typeId: number, nameAr: string, nameEn: string, total: number }[]
}
interface PaymentHistory {
  rows: { id: number, userId: number, name: string, department: { nameAr: string, nameEn: string } | null, branch: { nameAr: string, nameEn: string } | null, month: string, amount: number, paidAt: string, paidBy: string | null }[]
  total: number
}

const month = ref(thisMonth())
const departmentId = ref('')
const query = computed(() => ({ month: month.value, ...(departmentId.value ? { departmentId: departmentId.value } : {}) }))

const { data: lookups } = await useFetch<LookupsResponse>('/api/lookups', { key: 'lookups' })
const { data, refresh, pending } = await useFetch<Payroll>('/api/payroll', { query })
const { data: history, refresh: refreshHistory, pending: historyPending } = await useFetch<PaymentHistory>('/api/payroll/payments', {
  query: computed(() => (perms.canViewAll.value && departmentId.value ? { departmentId: departmentId.value } : {})),
})

const error = ref('')
const message = ref('')
const paying = ref<number | null>(null)
async function pay(row: Row) {
  if (!confirm(t('payroll.confirmPay', { name: row.user.name, month: formatMonth(month.value, locale.value), amount: formatMoney(row.net, locale.value) }))) return
  error.value = ''
  message.value = ''
  paying.value = row.user.id
  try {
    await $fetch('/api/payroll/pay', { method: 'POST', body: { userId: row.user.id, month: month.value } })
    message.value = t('payroll.paidSuccess', { name: row.user.name })
    await Promise.all([refresh(), refreshHistory()])
  }
  catch (e) { error.value = apiError(e) }
  finally { paying.value = null }
}
</script>

<template>
  <div>
    <AlertBox v-if="error" class="mb-4">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success" class="mb-4">{{ message }}</AlertBox>

    <div class="card mb-4 grid gap-3 p-4 sm:grid-cols-2">
      <div>
        <label class="label" for="month">{{ t('deductions.month') }}</label>
        <input id="month" v-model="month" type="month" class="input">
      </div>
      <div v-if="perms.canViewAll.value">
        <label class="label" for="dept">{{ t('employees.department') }}</label>
        <select id="dept" v-model="departmentId" class="input">
          <option value="">{{ t('employees.allDepartments') }}</option>
          <option v-for="d in lookups?.departments" :key="d.id" :value="String(d.id)">{{ localName(d, locale) }}</option>
        </select>
      </div>
    </div>

    <div v-if="data" class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.base') }}</p><p class="ltr-nums mt-1 font-bold">{{ formatMoney(data.totals.baseSalary, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.allowances') }}</p><p class="ltr-nums mt-1 font-bold text-emerald-700">{{ formatMoney(data.totals.allowances, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.gross') }}</p><p class="ltr-nums mt-1 font-bold">{{ formatMoney(data.totals.grossSalary, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.advances') }}</p><p class="ltr-nums mt-1 font-bold text-amber-700">{{ formatMoney(data.totals.advances, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.recurring') }}</p><p class="ltr-nums mt-1 font-bold text-rose-700">{{ formatMoney(data.totals.recurring, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.deductions') }}</p><p class="ltr-nums mt-1 font-bold text-rose-700">{{ formatMoney(data.totals.deductions, locale) }}</p></div>
      <div class="card p-4"><p class="text-xs text-slate-500">{{ t('salary.net') }}</p><p class="ltr-nums mt-1 font-bold text-brand-700">{{ formatMoney(data.totals.net, locale) }}</p></div>
    </div>

    <div v-if="data?.recurringByType.length" class="card mb-4 p-4">
      <p class="mb-2 text-sm font-semibold text-slate-700">{{ t('recurring.byType') }}</p>
      <div class="flex flex-wrap gap-2">
        <span v-for="r in data.recurringByType" :key="r.typeId" class="chip bg-rose-50 text-rose-700">
          {{ locale === 'ar' ? r.nameAr : r.nameEn }}: <b class="ltr-nums">{{ formatMoney(r.total, locale) }}</b>
        </span>
      </div>
    </div>

    <LoadingState v-if="pending && !data" :label="t('common.loading')" />
    <EmptyState v-else-if="!data?.rows.length" icon="money" :text="t('employees.empty')" />
    <div v-else class="card overflow-x-auto">
      <table class="w-full min-w-[820px] text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="p-3 text-start font-semibold">{{ t('deductions.employee') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.base') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.allowances') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.gross') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.advances') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.recurring') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.deductions') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('salary.net') }}</th>
            <th class="p-3 text-end font-semibold">{{ t('payroll.paymentStatus') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="r in data.rows" :key="r.user.id" class="hover:bg-slate-50">
            <td class="p-3">
              <NuxtLink :to="`/employees/${r.user.id}`" class="flex items-center gap-2 font-medium text-slate-900">
                <UserAvatar :name="r.user.name" :src="r.user.photoUrl" :size="30" />
                <span>{{ r.user.name }}</span>
              </NuxtLink>
            </td>
            <td class="ltr-nums p-3 text-end">{{ formatMoney(r.baseSalary, locale) }}</td>
            <td class="ltr-nums p-3 text-end text-emerald-700"><span>{{ r.allowances ? formatMoney(r.allowances, locale) : '—' }}</span><span v-if="r.overtimeAmount" class="block text-xs">{{ t('salary.overtime') }}: {{ formatMoney(r.overtimeAmount, locale) }} · {{ r.overtimeHours }} {{ t('tasks.hoursUnit') }}</span></td>
            <td class="ltr-nums p-3 text-end">{{ formatMoney(r.grossSalary, locale) }}</td>
            <td class="ltr-nums p-3 text-end text-amber-700">{{ r.advances ? formatMoney(r.advances, locale) : '—' }}</td>
            <td class="ltr-nums p-3 text-end text-rose-700">{{ r.recurring ? formatMoney(r.recurring, locale) : '—' }}</td>
            <td class="ltr-nums p-3 text-end text-rose-700">{{ r.deductions ? formatMoney(r.deductions, locale) : '—' }}</td>
            <td class="ltr-nums p-3 text-end font-bold text-brand-700"><span>{{ formatMoney(r.net, locale) }}</span><span class="block text-[11px] font-normal" :class="r.signedAt ? 'text-emerald-700' : 'text-amber-700'">{{ r.signedAt ? t('salary.signed') : t('salary.needsSignature') }}</span></td>
            <td class="p-3 text-end">
              <template v-if="r.paid">
                <span class="chip bg-emerald-50 text-emerald-700">{{ t('payroll.paid') }}</span>
                <div class="mt-1 text-xs text-slate-500">{{ formatDateTime(r.paidAt) }} · <span class="ltr-nums">{{ formatMoney(r.paymentAmount ?? 0, locale) }}</span></div>
              </template>
              <template v-else-if="perms.canManage.value">
                <button type="button" class="btn-secondary px-3 py-1.5" :disabled="paying === r.user.id" @click="pay(r)">
                  <LoadingLabel v-if="paying === r.user.id" :label="t('common.loading')" />
                  <span v-else>{{ t('payroll.markPaid') }}</span>
                </button>
              </template>
              <span v-else class="chip bg-amber-50 text-amber-800">{{ t('payroll.unpaid') }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <section class="mt-8">
      <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-slate-900">{{ t('payroll.paymentHistory') }}</h2>
          <p class="text-sm text-slate-500">{{ t('payroll.paymentHistoryHint') }}</p>
        </div>
        <p v-if="history" class="font-bold text-brand-700">{{ t('payroll.totalPaid') }}: {{ formatMoney(history.total, locale) }}</p>
      </div>
      <LoadingState v-if="historyPending && !history" :label="t('common.loading')" />
      <EmptyState v-else-if="!history?.rows.length" icon="money" :text="t('payroll.noPayments')" />
      <div v-else class="card overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="p-3 text-start font-semibold">{{ t('deductions.employee') }}</th>
              <th class="p-3 text-start font-semibold">{{ t('employees.department') }}</th>
              <th class="p-3 text-start font-semibold">{{ t('deductions.month') }}</th>
              <th class="p-3 text-end font-semibold">{{ t('salary.net') }}</th>
              <th class="p-3 text-start font-semibold">{{ t('payroll.paidAt') }}</th>
              <th class="p-3 text-start font-semibold">{{ t('payroll.recordedBy') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="p in history.rows" :key="p.id" class="hover:bg-slate-50">
              <td class="p-3"><NuxtLink :to="`/employees/${p.userId}`" class="font-medium text-slate-900 hover:text-brand-700">{{ p.name }}</NuxtLink></td>
              <td class="p-3 text-slate-600">{{ localName(p.department, locale) }}<template v-if="p.branch"> · {{ localName(p.branch, locale) }}</template></td>
              <td class="p-3">{{ formatMonth(p.month, locale) }}</td>
              <td class="ltr-nums p-3 text-end font-semibold text-brand-700">{{ formatMoney(p.amount, locale) }}</td>
              <td class="ltr-nums p-3">{{ formatDateTime(p.paidAt) }}</td>
              <td class="p-3 text-slate-600">{{ p.paidBy || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
