<script setup lang="ts">
definePageMeta({ layout: false, middleware: 'role-layout' })
const { t, locale } = useI18n()
const apiError = useApiError()
const perms = usePermissions()
type Person = { id: number, name: string }
type RecordItem = { id: number, kind: 'WARNING' | 'REWARD', title: string, reason: string, amount: number | null, month: string | null, createdAt: string, user: Person }
const { data: rows, refresh } = await useFetch<RecordItem[]>('/api/discipline', { default: () => [] })
const { data: people } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: perms.canManage.value })
const form = reactive({ userId: 0, kind: 'WARNING' as RecordItem['kind'], title: '', reason: '', amount: null as number | null, month: '' })
const error = ref(''); const busy = ref(false)
async function save() {
  error.value = ''; busy.value = true
  try { await $fetch('/api/discipline', { method: 'POST', body: { ...form, amount: form.kind === 'REWARD' ? form.amount : null, month: form.month || null } }); form.title = ''; form.reason = ''; form.amount = null; await refresh() }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
</script>
<template>
  <div class="mx-auto max-w-4xl space-y-4">
    <PageHeader :title="t('discipline.title')" back="/" />
    <AlertBox v-if="error">{{ error }}</AlertBox>
    <form v-if="perms.canManage.value" class="card grid gap-3 p-4 sm:grid-cols-2" @submit.prevent="save">
      <label><span class="label">{{ t('discipline.employee') }}</span><select v-model.number="form.userId" class="input" required><option :value="0" disabled>{{ t('custody.chooseEmployee') }}</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
      <label><span class="label">{{ t('discipline.kind') }}</span><select v-model="form.kind" class="input"><option value="WARNING">{{ t('discipline.warning') }}</option><option value="REWARD">{{ t('discipline.reward') }}</option></select></label>
      <label><span class="label">{{ t('discipline.subject') }}</span><input v-model="form.title" class="input" maxlength="180" required></label>
      <label v-if="form.kind === 'REWARD'"><span class="label">{{ t('discipline.amount') }}</span><input v-model.number="form.amount" class="input" type="number" min="0" step="0.001"></label>
      <label v-if="form.kind === 'REWARD'"><span class="label">{{ t('discipline.month') }}</span><input v-model="form.month" class="input" type="month"></label>
      <label class="sm:col-span-2"><span class="label">{{ t('discipline.reason') }}</span><textarea v-model="form.reason" class="input min-h-20" required maxlength="5000" /></label>
      <button class="btn-primary sm:col-span-2" :disabled="busy || !form.userId">{{ t('common.save') }}</button>
    </form>
    <div v-if="!rows?.length" class="card p-8 text-center text-sm text-slate-500">{{ t('discipline.empty') }}</div>
    <article v-for="row in rows" :key="row.id" class="card p-4" :class="row.kind === 'REWARD' ? 'border-emerald-200' : 'border-amber-200'">
      <div class="flex flex-wrap items-start gap-2"><div class="min-w-0 flex-1"><h2 class="font-semibold">{{ row.title }}</h2><p class="text-sm text-slate-600">{{ row.user.name }} · {{ formatDate(row.createdAt) }}</p></div><span class="chip" :class="row.kind === 'REWARD' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ row.kind === 'REWARD' ? t('discipline.reward') : t('discipline.warning') }}</span></div>
      <p class="mt-3 whitespace-pre-line text-sm text-slate-700">{{ row.reason }}</p>
      <p v-if="row.amount !== null" class="mt-2 font-semibold text-emerald-700">{{ formatMoney(row.amount, locale) }} <span v-if="row.month">· {{ formatMonth(row.month, locale) }}</span></p>
    </article>
  </div>
</template>
