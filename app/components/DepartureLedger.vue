<script setup lang="ts">
const props = defineProps<{ employeeId: number, canEdit: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const apiError = useApiError()
const thisYear = new Date().getFullYear()
type Entry = { id: number, year: number, hours: number, note: string, createdAt: string, createdBy: string | null }
const { data, refresh } = await useFetch<Entry[]>(() => `/api/employees/${props.employeeId}/departure-ledger`, { key: `departure-ledger-${props.employeeId}` })
const form = reactive({ year: thisYear, hours: 0, note: '' })
const busy = ref(false)
const error = ref('')
const saved = ref(false)
const rowsData = computed(() => [thisYear, thisYear - 1].map(year => data.value?.find(row => row.year === year) ?? { id: -year, year, hours: 0, note: t('departureLedger.notEntered'), createdAt: '', createdBy: null }))

async function save() {
  busy.value = true; error.value = ''; saved.value = false
  try {
    await $fetch(`/api/employees/${props.employeeId}/departure-ledger`, { method: 'PUT', body: { ...form, hours: Number(form.hours) } })
    await refresh()
    saved.value = true
    emit('saved')
  }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
</script>

<template>
  <section class="card space-y-3 p-4">
    <div><h3 class="font-bold text-slate-900">{{ t('departureLedger.title') }}</h3><p class="text-xs text-slate-500">{{ t('departureLedger.hint') }}</p></div>
    <div v-if="rowsData.length" class="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
      <div v-for="row in rowsData" :key="row.id" class="flex items-center justify-between gap-3 px-3 py-2 text-sm">
        <div><b class="ltr-nums">{{ row.year }}</b><p class="text-xs text-slate-500">{{ row.note }}<span v-if="row.createdBy"> · {{ row.createdBy }} · {{ formatDate(row.createdAt) }}</span></p></div>
        <span class="ltr-nums font-semibold">{{ row.hours }} {{ t('departureLedger.hours') }}</span>
      </div>
    </div>
    <p v-else class="text-sm text-slate-500">{{ t('departureLedger.empty') }}</p>
    <form v-if="canEdit" class="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2" @submit.prevent="save">
      <label class="text-sm">{{ t('leaveLedger.year') }}<select v-model.number="form.year" class="input mt-1"><option :value="thisYear">{{ thisYear }}</option><option :value="thisYear - 1">{{ thisYear - 1 }}</option></select></label>
      <label class="text-sm">{{ t('departureLedger.hours') }}<input v-model.number="form.hours" class="input mt-1 ltr-nums" type="number" min="0" max="10000" step="0.25" required></label>
      <label class="text-sm sm:col-span-2">{{ t('leaveLedger.note') }}<input v-model="form.note" class="input mt-1" maxlength="255" minlength="2" required></label>
      <AlertBox v-if="error" class="sm:col-span-2">{{ error }}</AlertBox>
      <p v-if="saved" class="text-sm text-emerald-700 sm:col-span-2">{{ t('common.saved') }}</p>
      <button class="btn-primary sm:col-span-2" :disabled="busy">{{ t('departureLedger.save') }}</button>
    </form>
  </section>
</template>
