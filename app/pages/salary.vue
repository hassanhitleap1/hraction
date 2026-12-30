<script setup lang="ts">
const { t, locale } = useI18n()
const apiError = useApiError()
useHead({ title: () => t('nav.payroll') })
type SalaryRow = { month: string, baseSalary: number, allowances: number, grossSalary: number, advances: number, deductions: number, recurring: number, net: number, overtimeHours: number, overtimeAmount: number, signedAt: string | null, paid: boolean, paidAt: string | null }
const { data: rows, refresh, pending } = await useFetch<SalaryRow[]>('/api/me/salaries', { default: () => [] })
const busyMonth = ref('')
const error = ref('')
const signed = ref('')

async function sign(row: SalaryRow) {
  busyMonth.value = row.month
  error.value = ''
  signed.value = ''
  try {
    await $fetch('/api/payroll/sign', { method: 'POST', body: { month: row.month } })
    signed.value = row.month
    await refresh()
  }
  catch (e) { error.value = apiError(e) }
  finally { busyMonth.value = '' }
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-3">
    <PageHeader :title="t('salary.title')" :subtitle="t('salary.subtitle')" back="/" />
    <AlertBox v-if="error">{{ error }}</AlertBox>
    <AlertBox v-if="signed" type="success">{{ t('salary.signatureSaved') }}</AlertBox>
    <LoadingState v-if="pending && !rows?.length" :label="t('common.loading')" />
    <EmptyState v-else-if="!rows?.length" icon="money" :text="t('salary.noSlips')" />
    <article v-for="row in rows" :key="row.month" class="card overflow-hidden">
      <header class="flex flex-wrap items-center gap-3 p-4">
        <div class="min-w-0 flex-1">
          <h2 class="font-bold text-slate-900">{{ formatMonth(row.month, locale) }}</h2>
          <p class="mt-0.5 text-sm text-slate-500">{{ t('salary.net') }} {{ formatMoney(row.net, locale) }}</p>
        </div>
        <button v-if="!row.signedAt" type="button" class="btn-primary min-h-10 px-4" :disabled="busyMonth === row.month" @click="sign(row)"><LoadingLabel v-if="busyMonth === row.month" :label="t('common.loading')" /><span v-else>{{ t('salary.sign') }}</span></button>
        <span v-else class="chip bg-emerald-50 text-emerald-700">{{ t('salary.signed') }}</span>
      </header>
      <details class="border-t border-slate-100 px-4 py-2"><summary class="min-h-10 cursor-pointer py-2 text-sm font-semibold text-brand-700">{{ t('salary.details') }}</summary><dl class="grid grid-cols-2 gap-x-4 gap-y-3 pb-3 text-sm sm:grid-cols-3">
        <div><dt class="text-xs text-slate-500">{{ t('salary.base') }}</dt><dd class="mt-1 font-semibold ltr-nums">{{ formatMoney(row.baseSalary, locale) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('salary.allowances') }}</dt><dd class="mt-1 font-semibold ltr-nums">{{ formatMoney(row.allowances, locale) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('salary.overtime') }} · {{ row.overtimeHours }} {{ t('tasks.hoursUnit') }}</dt><dd class="mt-1 font-semibold text-emerald-700 ltr-nums">{{ formatMoney(row.overtimeAmount, locale) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('salary.advances') }}</dt><dd class="mt-1 font-semibold text-amber-700 ltr-nums">{{ formatMoney(row.advances, locale) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('salary.deductions') }}</dt><dd class="mt-1 font-semibold text-rose-700 ltr-nums">{{ formatMoney(row.deductions + row.recurring, locale) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('payroll.paymentStatus') }}</dt><dd class="mt-1 font-semibold">{{ row.paid ? t('payroll.paid') : t('payroll.unpaid') }}</dd></div>
      </dl></details>
    </article>
  </div>
</template>
