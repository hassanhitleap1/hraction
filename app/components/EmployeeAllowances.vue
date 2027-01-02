<script setup lang="ts">
const props = defineProps<{ employeeId: number, canEdit: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t, locale } = useI18n()
const apiError = useApiError()
type Item = { id: number, typeId: number, nameAr: string, nameEn: string, amount: number }
type AllowanceType = { id: number, nameAr: string, nameEn: string, defaultAmount: number }
const { data, refresh } = await useFetch<{ month: string, items: Item[], types: AllowanceType[] }>(
  () => `/api/employees/${props.employeeId}/allowances`,
  { key: `employee-allowances-${props.employeeId}` },
)
const { data: types } = await useFetch<AllowanceType[]>('/api/allowance-types', { key: 'allowance-types', immediate: props.canEdit })
const label = (item: { nameAr: string, nameEn: string }) => locale.value === 'ar' ? item.nameAr : item.nameEn
const list = ref<{ typeId: number, amount: number }[]>([])
watch(data, value => { list.value = (value?.items ?? []).map(({ typeId, amount }) => ({ typeId, amount })) }, { immediate: true })
const total = computed(() => (data.value?.items ?? []).reduce((sum, item) => sum + item.amount, 0))
const available = computed(() => (types.value ?? []).filter(type => !list.value.some(item => item.typeId === type.id)))
const picked = ref('')
const pickedAmount = ref(0)
const selectedType = computed(() => types.value?.find(type => type.id === Number(picked.value)))
watch(picked, () => { pickedAmount.value = selectedType.value?.defaultAmount ?? 0 })
const error = ref('')
const saved = ref(false)
const saving = ref(false)
function add() {
  if (!selectedType.value) return
  list.value.push({ typeId: selectedType.value.id, amount: Number(pickedAmount.value) || 0 })
  picked.value = ''
  pickedAmount.value = 0
}
function remove(typeId: number) { list.value = list.value.filter(item => item.typeId !== typeId) }

async function save() {
  error.value = ''; saved.value = false; saving.value = true
  try {
    await $fetch(`/api/employees/${props.employeeId}/allowances`, { method: 'PUT', body: { items: list.value.filter(item => item.typeId > 0 && item.amount > 0) } })
    await refresh()
    saved.value = true
    emit('saved')
  }
  catch (e) { error.value = apiError(e) }
  finally { saving.value = false }
}
</script>

<template>
  <section class="card space-y-3 p-4">
    <div class="flex items-center justify-between gap-2">
      <div><h3 class="font-bold text-slate-900">{{ t('allowances.title') }}</h3><p class="text-xs text-slate-500">{{ t('allowances.hint') }}</p></div>
      <span class="shrink-0 text-sm font-bold text-emerald-700">{{ formatMoney(total, locale) }}</span>
    </div>
    <p v-if="error" class="text-sm text-rose-700">{{ error }}</p>
    <p v-if="saved" class="text-sm text-emerald-700">{{ t('common.saved') }}</p>
    <template v-if="!canEdit">
      <p v-if="!data?.items.length" class="text-sm text-slate-500">{{ t('allowances.none') }}</p>
      <ul v-else class="divide-y divide-slate-100 text-sm"><li v-for="item in data.items" :key="item.id" class="flex justify-between py-2"><span>{{ label(item) }}</span><span class="ltr-nums">{{ formatMoney(item.amount, locale) }}</span></li></ul>
    </template>
    <form v-else class="space-y-3" @submit.prevent="save">
      <p v-if="!data?.types.length" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{{ t('allowances.defineTypesFirst') }} <NuxtLink to="/admin/allowance-types" class="font-semibold underline">{{ t('allowances.manageTypes') }}</NuxtLink></p>
      <p v-else-if="!list.length" class="text-sm text-slate-500">{{ t('allowances.none') }}</p>
      <div v-for="item in list" :key="item.typeId" class="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
        <span class="pb-3 text-sm font-medium">{{ label(data.types.find(type => type.id === item.typeId) ?? { nameAr: '', nameEn: '' }) }}</span>
        <label class="text-xs text-slate-500">{{ t('allowances.amount') }}<input v-model.number="item.amount" class="input mt-1 ltr-nums" type="number" min="0.001" step="0.001" required></label>
        <button type="button" class="btn-ghost px-2" :aria-label="t('allowances.remove')" @click="remove(item.typeId)"><AppIcon name="close" :size="18" /></button>
      </div>
      <div v-if="available.length" class="grid grid-cols-1 items-end gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
        <label class="text-xs text-slate-500">{{ t('allowances.name') }}<select v-model="picked" class="input mt-1"><option value="">{{ t('common.choose') }}</option><option v-for="type in available" :key="type.id" :value="String(type.id)">{{ label(type) }}</option></select></label>
        <label class="text-xs text-slate-500">{{ t('allowances.amount') }}<input v-model.number="pickedAmount" class="input mt-1 ltr-nums" type="number" min="0" step="0.001" :disabled="!picked"></label>
        <button type="button" class="btn-secondary px-3" :disabled="!picked" @click="add">{{ t('allowances.add') }}</button>
      </div>
      <div v-if="canEdit && data?.types.length" class="border-t border-slate-100 pt-3"><button type="submit" class="btn-primary w-full" :disabled="saving">{{ t('common.save') }}</button></div>
    </form>
  </section>
</template>
