<script setup lang="ts">
definePageMeta({ layout: 'default' })
const { t, locale } = useI18n()
const apiError = useApiError()
const { user } = useUserSession()
const canManageCustody = computed(() => user.value?.role === 'IT' || user.value?.role === 'CEO')
type Person = { id: number, name: string }
type Item = { id: number, title: string, serialNumber: string | null, value: number | null, notes: string | null, assignedAt: string, acceptedAt: string | null, returnedAt: string | null, user: Person }
const { data: items, refresh } = await useFetch<Item[]>('/api/custody', { default: () => [] })
const { data: people } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: canManageCustody.value })
const form = reactive({ userId: 0, title: '', serialNumber: '', value: null as number | null, notes: '' })
const custodyTotal = computed(() => (items.value ?? []).filter(item => !item.returnedAt).reduce((sum, item) => sum + (item.value ?? 0), 0))
const error = ref('')
const busy = ref(false)
async function assign() {
  error.value = ''; busy.value = true
  try { await $fetch('/api/custody', { method: 'POST', body: { ...form, serialNumber: form.serialNumber || null, notes: form.notes || null } }); form.title = ''; form.serialNumber = ''; form.value = null; form.notes = ''; await refresh() }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
async function action(item: Item, kind: 'accept' | 'return') {
  try { await $fetch(`/api/custody/${item.id}${kind === 'accept' ? '/accept' : ''}`, { method: 'POST', body: kind === 'accept' ? {} : { action: 'return' } }); await refresh() }
  catch (e) { error.value = apiError(e) }
}
</script>
<template>
  <div class="mx-auto max-w-4xl space-y-4">
    <PageHeader :title="t('custody.title')" back="/" />
    <AlertBox v-if="error">{{ error }}</AlertBox>
    <section v-if="!canManageCustody && user?.role !== 'HR'" class="rounded-3xl bg-gradient-to-br from-slate-700 to-slate-900 p-5 text-white shadow-sm"><p class="text-sm text-white/70">{{ t('custody.myItems') }}</p><p class="mt-1 text-3xl font-bold ltr-nums">{{ formatMoney(custodyTotal, locale) }}</p><p class="mt-2 text-sm text-white/70">{{ t('custody.keepSafe') }}</p></section>
    <form v-if="canManageCustody" class="card grid gap-3 p-4 sm:grid-cols-2" @submit.prevent="assign">
      <label><span class="label">{{ t('custody.employee') }}</span><select v-model.number="form.userId" class="input" required><option :value="0" disabled>{{ t('custody.chooseEmployee') }}</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
      <label><span class="label">{{ t('custody.item') }}</span><input v-model="form.title" class="input" required maxlength="180"></label>
      <label><span class="label">{{ t('custody.serial') }}</span><input v-model="form.serialNumber" class="input" maxlength="100"></label>
      <label><span class="label">{{ t('custody.value') }}</span><input v-model.number="form.value" class="input" type="number" min="0" step="0.001"></label>
      <label><span class="label">{{ t('custody.notes') }}</span><input v-model="form.notes" class="input" maxlength="5000"></label>
      <button class="btn-primary sm:col-span-2" :disabled="busy || !form.userId">{{ t('custody.assign') }}</button>
    </form>
    <div v-if="!items?.length" class="card p-8 text-center text-sm text-slate-500">{{ t('custody.empty') }}</div>
    <article v-for="item in items" :key="item.id" class="card flex flex-wrap items-center gap-3 p-4" :class="!item.acceptedAt && !item.returnedAt ? 'border-amber-300' : ''">
      <div class="min-w-0 flex-1"><h2 class="font-semibold">{{ item.title }}</h2><p class="text-sm text-slate-600">{{ item.user.name }} <span v-if="item.serialNumber">· {{ item.serialNumber }}</span></p><p v-if="item.notes" class="mt-1 text-xs text-slate-500">{{ item.notes }}</p></div>
      <span v-if="item.value !== null" class="text-sm font-semibold text-brand-700 ltr-nums">{{ formatMoney(item.value, locale) }}</span>
      <span class="chip" :class="item.returnedAt ? 'bg-slate-100 text-slate-600' : item.acceptedAt ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ item.returnedAt ? t('custody.returned') : item.acceptedAt ? t('custody.accepted') : t('custody.pending') }}</span>
      <button v-if="item.user.id === user?.id && !item.acceptedAt && !item.returnedAt" class="btn min-h-11 bg-amber-500 text-white shadow-sm hover:bg-amber-600" @click="action(item, 'accept')">{{ t('custody.accept') }}</button>
      <button v-if="canManageCustody && !item.returnedAt" class="btn-secondary" @click="action(item, 'return')">{{ t('custody.markReturned') }}</button>
    </article>
  </div>
</template>
