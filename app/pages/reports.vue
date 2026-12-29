<script setup lang="ts">
definePageMeta({ roles: ['HR', 'IT', 'CEO'] })

const { t, locale } = useI18n()
useHead({ title: () => t('nav.reports') })

interface AttendanceDay {
  day: number
  date: string
  expected: number
  present: number
  absent: number
  excused: number
}
interface AttendanceReport {
  month: string
  employees: {
    id: number
    name: string
    photoUrl: string | null
    totals: { expected: number, present: number, absent: number, excused: number }
    days: AttendanceDay[]
  }[]
  totals: { expected: number, present: number, absent: number, excused: number }
  days: AttendanceDay[]
}
interface AdvanceReport {
  month: string
  employees: {
    user: { id: number, name: string, photoUrl: string | null }
    requests: { id: number, amount: number, installments: number, status: string, createdAt: string }[]
    requestedAmount: number
    approvedAmount: number
    installmentAmount: number
    installmentCount: number
  }[]
  totals: { requestCount: number, requestedAmount: number, approvedAmount: number, installmentAmount: number }
}
interface PayrollReport {
  month: string
  rows: {
    user: { id: number, name: string, photoUrl: string | null }
    baseSalary: number
    allowances: number
    grossSalary: number
    advances: number
    deductions: number
    recurring: number
    net: number
    paid: boolean
    paidAt: string | null
    paymentAmount: number | null
  }[]
  totals: { baseSalary: number, allowances: number, grossSalary: number, advances: number, deductions: number, recurring: number, net: number }
}

const month = ref(thisMonth())
const activeReport = ref<'attendance' | 'advances' | 'payroll'>('attendance')
const selectedEmployeeId = ref<number | 'all'>('all')
const { data: report, pending, error } = await useFetch<AttendanceReport>('/api/reports/attendance', {
  query: computed(() => ({ month: month.value })),
})
const { data: advanceReport, pending: advancesPending, error: advancesError } = await useFetch<AdvanceReport>('/api/reports/advances', {
  query: computed(() => ({ month: month.value })),
})
const { data: payrollReport, pending: payrollPending, error: payrollError } = await useFetch<PayrollReport>('/api/payroll', {
  query: computed(() => ({ month: month.value })),
})
const advanceEmployees = computed(() => (advanceReport.value?.employees ?? []).filter(employee => employee.requests.length || employee.installmentCount))
const unpaidCount = computed(() => payrollReport.value?.rows.filter(row => !row.paid).length ?? 0)
const selectedEmployee = computed(() => report.value?.employees.find(employee => employee.id === selectedEmployeeId.value) ?? null)
const displayedDays = computed(() => selectedEmployee.value?.days ?? report.value?.days ?? [])
const displayedTotals = computed(() => selectedEmployee.value?.totals ?? report.value?.totals ?? { expected: 0, present: 0, absent: 0, excused: 0 })

const plot = { left: 28, right: 936, top: 24, baseline: 240 }
const scaleMax = computed(() => Math.max(1, ...displayedDays.value.map(day => day.expected)))
const groupWidth = computed(() => (plot.right - plot.left) / Math.max(1, displayedDays.value.length || 31))
const barWidth = computed(() => Math.min(10, groupWidth.value * 0.28))
const barHeight = (value: number) => (plot.baseline - plot.top) * value / scaleMax.value
const barY = (value: number) => plot.baseline - barHeight(value)
const barX = (index: number, side: 'present' | 'absent') => {
  const center = plot.left + groupWidth.value * (index + 0.5)
  return center + (side === 'present' ? -barWidth.value - 1 : 1)
}
const axisValues = computed(() => [...new Set([0, Math.ceil(scaleMax.value / 2), scaleMax.value])])
const showDayLabel = (day: number, count: number) => day === 1 || day % 5 === 0 || day === count
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-4">
    <PageHeader :title="t('nav.reports')" back="/" />

    <div class="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
      <button type="button" class="tab min-w-max" :class="{ 'tab-active': activeReport === 'attendance' }" @click="activeReport = 'attendance'">{{ t('reports.tabAttendance') }}</button>
      <button type="button" class="tab min-w-max" :class="{ 'tab-active': activeReport === 'advances' }" @click="activeReport = 'advances'">{{ t('reports.tabAdvances') }}</button>
      <button type="button" class="tab min-w-max" :class="{ 'tab-active': activeReport === 'payroll' }" @click="activeReport = 'payroll'">{{ t('reports.tabPayroll') }}</button>
    </div>

    <section v-if="activeReport === 'attendance'" class="card p-4 sm:p-5">
      <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="font-bold text-slate-900">{{ t('reports.attendanceTitle') }}</h2>
          <p class="mt-1 text-sm text-slate-500">{{ t('reports.attendanceHint') }}</p>
        </div>
          <label class="min-w-44">
            <span class="label">{{ t('common.month') }}</span>
            <input v-model="month" type="month" class="input ltr-nums">
          </label>
          <label class="min-w-52">
            <span class="label">{{ t('reports.employee') }}</span>
            <select v-model="selectedEmployeeId" class="input">
              <option value="all">{{ t('reports.allEmployees') }}</option>
              <option v-for="employee in report?.employees" :key="employee.id" :value="employee.id">{{ employee.name }}</option>
            </select>
          </label>
      </div>

      <AlertBox v-if="error" type="error">{{ t('reports.loadFailed') }}</AlertBox>
      <LoadingState v-else-if="pending && !report" :label="t('common.loading')" />
      <EmptyState v-else-if="report && !report.employees.length" icon="users" :text="t('reports.noEmployees')" />
      <template v-else-if="report">
        <p class="mb-4 text-sm font-semibold text-slate-700">
          {{ selectedEmployee?.name ?? t('reports.allEmployees') }}
        </p>
        <div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl bg-slate-50 p-3">
            <p class="text-xs text-slate-500">{{ t('reports.expectedDays') }}</p>
            <p class="mt-1 text-xl font-bold ltr-nums text-slate-900">{{ displayedTotals.expected }}</p>
          </div>
          <div class="rounded-xl bg-emerald-50 p-3">
            <p class="text-xs text-emerald-800">{{ t('reports.presentDays') }}</p>
            <p class="mt-1 text-xl font-bold ltr-nums text-emerald-800">{{ displayedTotals.present }}</p>
          </div>
          <div class="rounded-xl bg-rose-50 p-3">
            <p class="text-xs text-rose-800">{{ t('reports.absentDays') }}</p>
            <p class="mt-1 text-xl font-bold ltr-nums text-rose-800">{{ displayedTotals.absent }}</p>
          </div>
          <div class="rounded-xl bg-sky-50 p-3">
            <p class="text-xs text-sky-800">{{ t('reports.excusedDays') }}</p>
            <p class="mt-1 text-xl font-bold ltr-nums text-sky-800">{{ displayedTotals.excused }}</p>
          </div>
        </div>

        <div class="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
          <span class="inline-flex items-center gap-2"><i class="h-2.5 w-2.5 rounded-sm bg-emerald-500" />{{ t('reports.present') }}</span>
          <span class="inline-flex items-center gap-2"><i class="h-2.5 w-2.5 rounded-sm bg-rose-500" />{{ t('reports.absent') }}</span>
        </div>

        <div class="overflow-x-auto">
          <svg
            class="min-w-[680px] w-full"
            viewBox="0 0 960 280"
            role="img"
            :aria-label="t('reports.attendanceChartLabel', { month: report.month, employee: selectedEmployee?.name ?? t('reports.allEmployees') })"
          >
            <g v-for="value in axisValues" :key="value">
              <line :x1="plot.left" :x2="plot.right" :y1="barY(value)" :y2="barY(value)" stroke="#e2e8f0" stroke-width="1" />
              <text :x="plot.left - 8" :y="barY(value) + 4" text-anchor="end" fill="#64748b" font-size="11">{{ value }}</text>
            </g>
            <g v-for="(day, index) in displayedDays" :key="day.date">
              <rect
                :x="barX(index, 'present')"
                :y="barY(day.present)"
                :width="barWidth"
                :height="Math.max(day.present ? 1 : 0, barHeight(day.present))"
                rx="2"
                fill="#10b981"
              >
                <title>{{ day.date }} · {{ t('reports.present') }}: {{ day.present }}</title>
              </rect>
              <rect
                :x="barX(index, 'absent')"
                :y="barY(day.absent)"
                :width="barWidth"
                :height="Math.max(day.absent ? 1 : 0, barHeight(day.absent))"
                rx="2"
                fill="#f43f5e"
              >
                <title>{{ day.date }} · {{ t('reports.absent') }}: {{ day.absent }}</title>
              </rect>
              <text
                v-if="showDayLabel(day.day, displayedDays.length)"
                :x="plot.left + groupWidth * (index + 0.5)"
                y="263"
                text-anchor="middle"
                fill="#64748b"
                font-size="11"
              >{{ day.day }}</text>
            </g>
          </svg>
        </div>
        <p class="mt-2 text-xs text-slate-500">{{ t('reports.absenceDefinition') }}</p>
      </template>
    </section>

    <section v-else-if="activeReport === 'advances'" class="card p-4 sm:p-5">
      <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="font-bold text-slate-900">{{ t('reports.advanceTitle') }}</h2>
          <p class="mt-1 text-sm text-slate-500">{{ t('reports.advanceHint') }}</p>
        </div>
        <label class="min-w-44">
          <span class="label">{{ t('common.month') }}</span>
          <input v-model="month" type="month" class="input ltr-nums">
        </label>
      </div>
      <AlertBox v-if="advancesError" type="error">{{ t('reports.loadFailed') }}</AlertBox>
      <LoadingState v-else-if="advancesPending && !advanceReport" :label="t('common.loading')" />
      <template v-else-if="advanceReport">
        <div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">{{ t('reports.advanceRequests') }}</p><p class="mt-1 text-xl font-bold ltr-nums">{{ advanceReport.totals.requestCount }}</p></div>
          <div class="rounded-xl bg-amber-50 p-3"><p class="text-xs text-amber-800">{{ t('reports.requestedAmount') }}</p><p class="mt-1 font-bold ltr-nums text-amber-800">{{ formatMoney(advanceReport.totals.requestedAmount, locale) }}</p></div>
          <div class="rounded-xl bg-emerald-50 p-3"><p class="text-xs text-emerald-800">{{ t('reports.approvedAmount') }}</p><p class="mt-1 font-bold ltr-nums text-emerald-800">{{ formatMoney(advanceReport.totals.approvedAmount, locale) }}</p></div>
          <div class="rounded-xl bg-rose-50 p-3"><p class="text-xs text-rose-800">{{ t('reports.installmentDeductions') }}</p><p class="mt-1 font-bold ltr-nums text-rose-800">{{ formatMoney(advanceReport.totals.installmentAmount, locale) }}</p></div>
        </div>
        <EmptyState v-if="!advanceEmployees.length" icon="advance" :text="t('reports.noAdvanceData')" />
        <div v-else class="card overflow-x-auto">
          <table class="w-full min-w-[760px] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="p-3 text-start font-semibold">{{ t('deductions.employee') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('reports.advanceRequests') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('reports.requestedAmount') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('reports.approvedAmount') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('reports.installmentDeductions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="row in advanceEmployees" :key="row.user.id" class="align-top hover:bg-slate-50">
                <td class="p-3">
                  <NuxtLink :to="'/employees/' + row.user.id" class="flex items-center gap-2 font-semibold text-slate-900">
                    <UserAvatar :name="row.user.name" :src="row.user.photoUrl" :size="30" />{{ row.user.name }}
                  </NuxtLink>
                  <details v-if="row.requests.length" class="mt-2 text-xs">
                    <summary class="cursor-pointer text-brand-700">{{ t('reports.requestDetails') }}</summary>
                    <ul class="mt-2 space-y-1 text-slate-600">
                      <li v-for="request in row.requests" :key="request.id">
                        <span class="ltr-nums">{{ formatDate(request.createdAt) }}</span> · {{ formatMoney(request.amount, locale) }} · {{ request.installments }} {{ t('reports.installments') }} · {{ t('statuses.' + request.status) }}
                      </li>
                    </ul>
                  </details>
                </td>
                <td class="ltr-nums p-3 text-end">{{ row.requests.length }}</td>
                <td class="ltr-nums p-3 text-end">{{ formatMoney(row.requestedAmount, locale) }}</td>
                <td class="ltr-nums p-3 text-end text-emerald-700">{{ formatMoney(row.approvedAmount, locale) }}</td>
                <td class="ltr-nums p-3 text-end text-rose-700">{{ formatMoney(row.installmentAmount, locale) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </section>

    <section v-else class="card p-4 sm:p-5">
      <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="font-bold text-slate-900">{{ t('reports.payrollTitle') }}</h2>
          <p class="mt-1 text-sm text-slate-500">{{ t('reports.payrollHint') }}</p>
        </div>
        <label class="min-w-44">
          <span class="label">{{ t('common.month') }}</span>
          <input v-model="month" type="month" class="input ltr-nums">
        </label>
      </div>
      <AlertBox v-if="payrollError" type="error">{{ t('reports.loadFailed') }}</AlertBox>
      <LoadingState v-else-if="payrollPending && !payrollReport" :label="t('common.loading')" />
      <template v-else-if="payrollReport">
        <div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl bg-slate-50 p-3"><p class="text-xs text-slate-500">{{ t('salary.gross') }}</p><p class="mt-1 font-bold ltr-nums">{{ formatMoney(payrollReport.totals.grossSalary, locale) }}</p></div>
          <div class="rounded-xl bg-brand-50 p-3"><p class="text-xs text-brand-800">{{ t('salary.net') }}</p><p class="mt-1 font-bold ltr-nums text-brand-800">{{ formatMoney(payrollReport.totals.net, locale) }}</p></div>
          <div class="rounded-xl bg-emerald-50 p-3"><p class="text-xs text-emerald-800">{{ t('payroll.totalPaid') }}</p><p class="mt-1 font-bold ltr-nums text-emerald-800">{{ formatMoney(payrollReport.rows.filter(row => row.paid).reduce((total, row) => total + (row.paymentAmount ?? 0), 0), locale) }}</p></div>
          <div class="rounded-xl bg-amber-50 p-3"><p class="text-xs text-amber-800">{{ t('reports.unpaidEmployees') }}</p><p class="mt-1 font-bold ltr-nums text-amber-800">{{ unpaidCount }}</p></div>
        </div>
        <EmptyState v-if="!payrollReport.rows.length" icon="money" :text="t('employees.empty')" />
        <div v-else class="card overflow-x-auto">
          <table class="w-full min-w-[900px] text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="p-3 text-start font-semibold">{{ t('deductions.employee') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('salary.base') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('salary.allowances') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('salary.advances') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('salary.deductions') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('salary.net') }}</th>
                <th class="p-3 text-end font-semibold">{{ t('payroll.paymentStatus') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="row in payrollReport.rows" :key="row.user.id">
                <td class="p-3"><NuxtLink :to="'/employees/' + row.user.id" class="flex items-center gap-2 font-medium text-slate-900"><UserAvatar :name="row.user.name" :src="row.user.photoUrl" :size="30" />{{ row.user.name }}</NuxtLink></td>
                <td class="ltr-nums p-3 text-end">{{ formatMoney(row.baseSalary, locale) }}</td>
                <td class="ltr-nums p-3 text-end">{{ formatMoney(row.allowances, locale) }}</td>
                <td class="ltr-nums p-3 text-end text-amber-700">{{ formatMoney(row.advances, locale) }}</td>
                <td class="ltr-nums p-3 text-end text-rose-700">{{ formatMoney(row.deductions + row.recurring, locale) }}</td>
                <td class="ltr-nums p-3 text-end font-bold text-brand-700">{{ formatMoney(row.net, locale) }}</td>
                <td class="p-3 text-end"><span class="chip" :class="row.paid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'">{{ row.paid ? t('payroll.paid') : t('payroll.unpaid') }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </section>
  </div>
</template>
