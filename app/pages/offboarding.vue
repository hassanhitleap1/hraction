<script setup lang="ts">
definePageMeta({ layout: false, middleware: 'role-layout' })
const { t } = useI18n()
const apiError = useApiError()
const perms = usePermissions()
type Person = { id: number, name: string }
type Checklist = { id: number, title: string, isComplete: boolean }
type CaseItem = { id: number, status: 'OPEN' | 'CLOSED', reason: string, lastWorkingDay: string, user: Person, checklist: Checklist[] }
const { data: cases, refresh } = await useFetch<CaseItem[]>('/api/offboarding', { default: () => [], immediate: perms.canManage.value })
const { data: people } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: perms.canManage.value })
const form = reactive({ userId: 0, reason: '', lastWorkingDay: '', settlementAmount: null as number | null, settlementNote: '' })
const error = ref(''); const busy = ref(false)
async function createCase() {
  error.value = ''; busy.value = true
  try { await $fetch('/api/offboarding', { method: 'POST', body: { ...form, settlementAmount: form.settlementAmount, settlementNote: form.settlementNote || null } }); form.reason = ''; form.lastWorkingDay = ''; form.settlementAmount = null; form.settlementNote = ''; await refresh() }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
async function setDone(item: Checklist, isComplete: boolean) {
  try { await $fetch(`/api/offboarding/${activeCase.value!.id}`, { method: 'PATCH', body: { action: 'checklist', itemId: item.id, isComplete } }); await refresh() }
  catch (e) { error.value = apiError(e) }
}
function toggleItem(item: Checklist, event: Event) { setDone(item, (event.target as HTMLInputElement).checked) }
const activeCase = computed(() => cases.value?.find(row => row.id === selectedId.value) ?? null)
const selectedId = ref<number | null>(null)
watch(cases, value => { if (!selectedId.value && value?.length) selectedId.value = value[0]!.id }, { immediate: true })
async function closeCase() {
  if (!activeCase.value) return
  try { await $fetch(`/api/offboarding/${activeCase.value.id}`, { method: 'PATCH', body: { action: 'close' } }); await refresh() }
  catch (e) { error.value = apiError(e) }
}
</script>
<template>
  <div class="mx-auto max-w-5xl space-y-4">
    <PageHeader :title="t('offboarding.title')" back="/" />
    <AlertBox v-if="error">{{ error }}</AlertBox>
    <form v-if="perms.canManage.value" class="card grid gap-3 p-4 sm:grid-cols-2" @submit.prevent="createCase">
      <label><span class="label">{{ t('custody.employee') }}</span><select v-model.number="form.userId" class="input" required><option :value="0" disabled>{{ t('custody.chooseEmployee') }}</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
      <label><span class="label">{{ t('offboarding.lastDay') }}</span><input v-model="form.lastWorkingDay" class="input" type="date" required></label>
      <label><span class="label">{{ t('offboarding.reason') }}</span><input v-model="form.reason" class="input" maxlength="100" required></label>
      <label><span class="label">{{ t('offboarding.settlement') }}</span><input v-model.number="form.settlementAmount" class="input" type="number" min="0" step="0.001"></label>
      <label class="sm:col-span-2"><span class="label">{{ t('offboarding.notes') }}</span><textarea v-model="form.settlementNote" class="input min-h-16" maxlength="5000" /></label>
      <button class="btn-primary sm:col-span-2" :disabled="busy || !form.userId">{{ t('offboarding.start') }}</button>
    </form>
    <div v-if="!cases?.length" class="card p-8 text-center text-sm text-slate-500">{{ t('offboarding.empty') }}</div>
    <div v-else class="grid gap-4 lg:grid-cols-[minmax(15rem,1fr)_2fr]">
      <nav class="card space-y-2 p-3" :aria-label="t('offboarding.title')"><button v-for="row in cases" :key="row.id" class="w-full rounded-xl border p-3 text-start" :class="selectedId === row.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200'" @click="selectedId = row.id"><span class="block font-semibold">{{ row.user.name }}</span><span class="text-xs text-slate-500">{{ row.status === 'OPEN' ? t('offboarding.open') : t('offboarding.closed') }} · {{ formatDate(row.lastWorkingDay) }}</span></button></nav>
      <section v-if="activeCase" class="card p-4"><div class="flex flex-wrap items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-lg font-bold">{{ activeCase.user.name }}</h2><p class="text-sm text-slate-500">{{ activeCase.reason }} · {{ t('offboarding.lastDay') }}: {{ formatDate(activeCase.lastWorkingDay) }}</p></div><span class="chip" :class="activeCase.status === 'OPEN' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'">{{ activeCase.status === 'OPEN' ? t('offboarding.open') : t('offboarding.closed') }}</span></div>
        <h3 class="mb-2 mt-5 font-semibold">{{ t('offboarding.clearance') }}</h3>
        <label v-for="item in activeCase.checklist" :key="item.id" class="flex min-h-12 items-center gap-3 border-b border-slate-100 last:border-0"><input type="checkbox" class="h-4 w-4 accent-brand-600" :checked="item.isComplete" :disabled="activeCase.status !== 'OPEN'" @change="toggleItem(item, $event)"><span class="text-sm" :class="item.isComplete ? 'text-slate-400 line-through' : 'text-slate-800'">{{ item.title }}</span></label>
        <button v-if="activeCase.status === 'OPEN'" class="btn-primary mt-4 w-full" :disabled="activeCase.checklist.some(item => !item.isComplete)" @click="closeCase">{{ t('offboarding.closeCase') }}</button>
      </section>
    </div>
  </div>
</template>
