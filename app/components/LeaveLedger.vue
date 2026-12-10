<script setup lang="ts">
// One employee's leave ledger: what was carried over and lost every year (written by the system when a year ends)
// and the opening balances / adjustments HR entered. HR / IT can add and delete their own entries and recalculate.
const props = defineProps<{ employeeId: number, canEdit: boolean }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const apiError = useApiError()

interface Entry {
  id: number
  year: number
  leaveType: 'ANNUAL' | 'SICK'
  kind: 'OPENING' | 'ADJUSTMENT' | 'CARRY_IN' | 'EXPIRED'
  days: number
  note: string | null
  createdAt: string
  createdBy: string | null
}

const { data, refresh } = await useFetch<{ firstYear: number, entries: Entry[] }>(
  () => `/api/employees/${props.employeeId}/leave-ledger`,
  { key: `leave-ledger-${props.employeeId}` },
)

// Plain string: keeps Nuxt's typed routes from inferring the URL (too deep for TypeScript)
const base = (): string => `/api/employees/${props.employeeId}/leave-ledger`
const thisYear = new Date().getFullYear()
const years = computed(() => [...new Set((data.value?.entries ?? []).map(e => e.year))].sort((a, b) => b - a))
const entriesOf = (year: number) => (data.value?.entries ?? []).filter(e => e.year === year)
const isManual = (e: Entry) => e.kind === 'OPENING' || e.kind === 'ADJUSTMENT'
const signed = (e: Entry) => (e.kind === 'EXPIRED' ? `− ${e.days}` : e.days > 0 && e.kind === 'ADJUSTMENT' ? `+ ${e.days}` : String(e.days))
const color = (e: Entry) =>
  e.kind === 'EXPIRED' ? 'text-rose-600' : e.kind === 'ADJUSTMENT' && e.days < 0 ? 'text-rose-600' : 'text-emerald-700'

// Add form
const yearChoices = computed(() => {
  const first = data.value?.firstYear ?? thisYear
  return Array.from({ length: Math.max(1, thisYear - first + 1) }, (_, i) => thisYear - i)
})
const form = reactive({ leaveType: 'ANNUAL' as 'ANNUAL' | 'SICK', kind: 'OPENING' as 'OPENING' | 'ADJUSTMENT', year: thisYear, days: 0, note: '' })

const error = ref('')
const message = ref('')
const busy = ref(false)

async function run(action: () => Promise<unknown>, done: string) {
  error.value = ''
  message.value = ''
  busy.value = true
  try {
    await action()
    await refresh()
    message.value = t(done)
    emit('saved')
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    busy.value = false
  }
}

const add = () => run(async () => {
  await $fetch(base(), { method: 'POST', body: { ...form, days: Number(form.days) } })
  Object.assign(form, { days: 0, note: '' })
}, 'leaveLedger.added')

const remove = (e: Entry) => {
  if (!confirm(t('leaveLedger.confirmDelete'))) return
  const url = `${base()}/${e.id}`
  void run(async () => {
    await $fetch(url, { method: 'DELETE' })
  }, 'leaveLedger.deleted')
}

const recalculate = () => {
  if (!confirm(t('leaveLedger.confirmRecalculate'))) return
  const url = `${base()}/recalculate`
  void run(async () => {
    await $fetch(url, { method: 'POST' })
  }, 'leaveLedger.recalculated')
}
</script>

<template>
  <div class="card p-4">
    <div class="mb-1 flex items-center justify-between gap-2">
      <h3 class="font-bold text-slate-900">{{ t('leaveLedger.title') }}</h3>
      <button v-if="canEdit" type="button" class="text-xs font-semibold text-brand-700 hover:underline" :disabled="busy" @click="recalculate">
        {{ t('leaveLedger.recalculate') }}
      </button>
    </div>
    <p class="mb-3 text-xs text-slate-500">{{ t('leaveLedger.hint') }}</p>

    <AlertBox v-if="error" class="mb-3">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success" class="mb-3">{{ message }}</AlertBox>

    <p v-if="!years.length" class="text-sm text-slate-500">{{ t('leaveLedger.empty') }}</p>
    <div v-for="year in years" :key="year" class="mb-3">
      <p class="ltr-nums mb-1 text-xs font-bold text-slate-500">{{ year }}</p>
      <ul class="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
        <li v-for="e in entriesOf(year)" :key="e.id" class="flex items-center gap-2 px-3 py-2 text-sm">
          <div class="min-w-0 flex-1">
            <p class="font-medium text-slate-800">
              {{ t(`leaveLedger.kinds.${e.kind}`) }} · <span class="text-slate-500">{{ t(`subtypes.${e.leaveType.toLowerCase()}`) }}</span>
            </p>
            <p v-if="e.note || e.createdBy" class="truncate text-xs text-slate-500">
              {{ e.note }}<template v-if="e.createdBy"> — {{ e.createdBy }}, <span class="ltr-nums">{{ formatDate(e.createdAt) }}</span></template>
            </p>
          </div>
          <span class="ltr-nums font-semibold" :class="color(e)">{{ signed(e) }}</span>
          <button
            v-if="canEdit && isManual(e)" type="button" class="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            :aria-label="t('leaveLedger.delete')" :disabled="busy" @click="remove(e)"
          >
            <AppIcon name="close" :size="16" />
          </button>
        </li>
      </ul>
    </div>

    <!-- HR / IT: opening balance or adjustment -->
    <form v-if="canEdit" class="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100" @submit.prevent="add">
      <div>
        <label class="label" for="ll-kind">{{ t('leaveLedger.kind') }}</label>
        <select id="ll-kind" v-model="form.kind" class="input">
          <option value="OPENING">{{ t('leaveLedger.kinds.OPENING') }}</option>
          <option value="ADJUSTMENT">{{ t('leaveLedger.kinds.ADJUSTMENT') }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="ll-type">{{ t('leaveLedger.leaveType') }}</label>
        <select id="ll-type" v-model="form.leaveType" class="input">
          <option value="ANNUAL">{{ t('subtypes.annual') }}</option>
          <option value="SICK">{{ t('subtypes.sick') }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="ll-year">{{ t('leaveLedger.year') }}</label>
        <select id="ll-year" v-model.number="form.year" class="input ltr-nums">
          <option v-for="y in yearChoices" :key="y" :value="y">{{ y }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="ll-days">{{ t('leaveLedger.days') }}</label>
        <input id="ll-days" v-model.number="form.days" class="input ltr-nums" type="number" step="0.5" :min="form.kind === 'OPENING' ? 0.5 : -365" max="365" required>
      </div>
      <div class="col-span-2">
        <label class="label" for="ll-note">{{ t('leaveLedger.note') }}</label>
        <input id="ll-note" v-model="form.note" class="input" maxlength="255" required>
        <p class="mt-1 text-xs text-slate-500">{{ t(form.kind === 'OPENING' ? 'leaveLedger.openingHint' : 'leaveLedger.adjustmentHint') }}</p>
      </div>
      <div class="col-span-2">
        <button type="submit" class="btn-primary w-full" :disabled="busy || !form.days">{{ t('leaveLedger.add') }}</button>
      </div>
    </form>
  </div>
</template>
