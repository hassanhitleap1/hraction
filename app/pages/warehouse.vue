<script setup lang="ts">
type Item = { id: number, name: string, sku: string | null, unit: string, quantity: number }
type Movement = { id: number, itemId: number, kind: 'IN' | 'OUT', quantity: number, note: string | null, createdAt: string, item: { id: number, name: string, unit: string }, user: { id: number, name: string } }
const { t, locale } = useI18n()
const perms = usePermissions()
const today = new Date().toISOString().slice(0, 10)
useHead({ title: () => t('warehouse.title') })
const filters = reactive({ from: '', to: '' })
const form = reactive({ itemId: 0, quantity: 1, note: '' })
const itemForm = reactive({ name: '', sku: '', unit: 'piece' })
const error = ref('')
const busy = ref(false)
const { data, refresh } = await useFetch<{ items: Item[], movements: Movement[] }>('/api/warehouse', { query: computed(() => ({ from: filters.from || undefined, to: filters.to || undefined })) })
const items = computed(() => data.value?.items ?? [])
const movements = computed(() => data.value?.movements ?? [])
const number = (n: number) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3 }).format(n)
const dateTime = (s: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s))

async function addItem() {
  busy.value = true; error.value = ''
  try {
    await $fetch('/api/warehouse/items', { method: 'POST', body: itemForm })
    itemForm.name = ''; itemForm.sku = ''; itemForm.unit = 'piece'
    await refresh()
  } catch (e: any) { error.value = e?.data?.statusMessage || e?.data?.data?.code || 'request_failed' }
  finally { busy.value = false }
}
async function move(kind: 'IN' | 'OUT') {
  busy.value = true; error.value = ''
  try {
    await $fetch('/api/warehouse/movements', { method: 'POST', body: { ...form, itemId: Number(form.itemId), kind, quantity: Number(form.quantity) } })
    form.note = ''; await refresh()
  } catch (e: any) { error.value = e?.data?.data?.code || e?.data?.statusMessage || 'request_failed' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader :title="t('warehouse.title')" :subtitle="t('warehouse.hint')" />

    <section v-if="perms.canManage.value" class="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2">
      <form class="space-y-3" @submit.prevent="addItem">
        <h2 class="font-bold text-slate-900">{{ t('warehouse.addItem') }}</h2>
        <input v-model="itemForm.name" required maxlength="180" class="input" :placeholder="t('warehouse.itemName')">
        <div class="grid grid-cols-2 gap-2">
          <input v-model="itemForm.sku" maxlength="80" class="input" :placeholder="t('warehouse.sku')">
          <input v-model="itemForm.unit" required maxlength="40" class="input" :placeholder="t('warehouse.unit')">
        </div>
        <button class="btn-primary" :disabled="busy">{{ t('warehouse.addItem') }}</button>
      </form>
      <form class="space-y-3" @submit.prevent="move('IN')">
        <h2 class="font-bold text-slate-900">{{ t('warehouse.receiveStock') }}</h2>
        <select v-model.number="form.itemId" required class="input"><option :value="0">{{ t('warehouse.selectItem') }}</option><option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }} ({{ number(item.quantity) }} {{ item.unit }})</option></select>
        <input v-model.number="form.quantity" required min="0.001" step="0.001" type="number" class="input" :placeholder="t('warehouse.quantity')">
        <input v-model="form.note" maxlength="500" class="input" :placeholder="t('warehouse.noteOptional')">
        <button class="btn-primary" :disabled="busy || !form.itemId">{{ t('warehouse.receiveStock') }}</button>
      </form>
      <p v-if="error" class="text-sm text-rose-700 md:col-span-2">{{ error }}</p>
    </section>

    <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <h2 class="border-b border-slate-100 px-4 py-3 font-bold">{{ t('warehouse.items') }}</h2>
      <div v-if="items.length" class="divide-y divide-slate-100">
        <div v-for="item in items" :key="item.id" class="flex items-center justify-between gap-3 px-4 py-3">
          <div class="min-w-0"><p class="truncate font-semibold text-slate-900">{{ item.name }}</p><p class="text-xs text-slate-500">{{ item.sku || '—' }}</p></div>
          <div class="shrink-0 text-end"><p class="font-bold" :class="item.quantity > 0 ? 'text-brand-800' : 'text-rose-700'">{{ number(item.quantity) }} {{ item.unit }}</p><p v-if="item.quantity <= 0" class="text-xs text-rose-600">{{ t('warehouse.outOfStock') }}</p></div>
        </div>
      </div>
      <EmptyState v-else :text="t('warehouse.emptyItems')" />
      <div v-if="!perms.canManage.value && items.some(item => item.quantity > 0)" class="grid gap-2 sm:grid-cols-2">
        <label class="text-sm text-slate-600">{{ t('warehouse.quantity') }}<input v-model.number="form.quantity" type="number" min="0.001" step="0.001" class="input mt-1"></label>
        <label class="text-sm text-slate-600">{{ t('warehouse.selectItem') }}<select v-model.number="form.itemId" required class="input mt-1"><option :value="0">{{ t('warehouse.selectItem') }}</option><option v-for="item in items.filter(i => i.quantity > 0)" :key="item.id" :value="item.id">{{ item.name }} ({{ number(item.quantity) }} {{ item.unit }})</option></select></label>
        <input v-model="form.note" maxlength="500" class="input sm:col-span-2" :placeholder="t('warehouse.noteOptional')">
        <button class="btn-primary sm:col-span-2" :disabled="busy || !form.itemId" @click="move('OUT')">{{ t('warehouse.take') }}</button>
      </div>
    </section>

    <section class="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div><h2 class="font-bold text-slate-900">{{ t('warehouse.movements') }}</h2><p class="text-sm text-slate-500">{{ t('warehouse.movementsHint') }}</p></div>
      <div class="grid gap-2 sm:grid-cols-3">
        <label class="text-sm text-slate-600">{{ t('common.from') }}<input v-model="filters.from" type="date" :max="filters.to || today" class="input mt-1"></label>
        <label class="text-sm text-slate-600">{{ t('common.to') }}<input v-model="filters.to" type="date" :min="filters.from || undefined" :max="today" class="input mt-1"></label>
        <button class="self-end text-sm font-semibold text-brand-700 underline" @click="filters.from = ''; filters.to = ''">{{ t('common.clear') }}</button>
      </div>
      <div v-if="movements.length" class="divide-y divide-slate-100">
        <div v-for="row in movements" :key="row.id" class="flex items-start justify-between gap-3 py-3 text-sm">
          <div><p class="font-semibold text-slate-900">{{ row.item.name }} <span :class="row.kind === 'IN' ? 'text-emerald-700' : 'text-amber-700'">· {{ row.kind === 'IN' ? t('warehouse.in') : t('warehouse.out') }}</span></p><p class="text-xs text-slate-500">{{ row.user.name }} · {{ dateTime(row.createdAt) }}<span v-if="row.note"> · {{ row.note }}</span></p></div>
          <span class="shrink-0 font-bold">{{ number(row.quantity) }} {{ row.item.unit }}</span>
        </div>
      </div>
      <EmptyState v-else :text="t('warehouse.emptyMovements')" />
    </section>
  </div>
</template>
