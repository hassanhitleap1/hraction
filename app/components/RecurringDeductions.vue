<script setup lang="ts">
// One employee's monthly deductions (social security, health insurance, cafeteria…).
// The kinds are defined beforehand on the "Deduction types" screen. HR / IT pick one from the list, set his amount
// and save (it applies every month from now on); everyone else who can see him just reads them.
const props = defineProps<{ employeeId: number, canEdit: boolean }>()
const emit = defineEmits<{ saved: [] }>()

const { t, locale } = useI18n()
const apiError = useApiError()

interface Item { typeId: number, nameAr: string, nameEn: string, amount: number }
interface DeductionType { id: number, nameAr: string, nameEn: string, defaultAmount: number }

const { data: current, refresh } = await useFetch<{ month: string, items: Item[] }>(
  () => `/api/employees/${props.employeeId}/recurring-deductions`,
  { key: `recurring-${props.employeeId}` },
)
const { data: types } = await useFetch<DeductionType[]>('/api/deduction-types', {
  key: 'deduction-types',
  immediate: props.canEdit,
})

const label = (x: { nameAr: string, nameEn: string }) => (locale.value === 'ar' ? x.nameAr : x.nameEn)
const typeOf = (id: number) => types.value?.find(x => x.id === id)

// What he will have after saving (starts as what he has now)
const list = ref<{ typeId: number, amount: number }[]>([])
watch(current, () => (list.value = (current.value?.items ?? []).map(i => ({ typeId: i.typeId, amount: i.amount }))), { immediate: true })

// The dropdown offers the types he doesn't have yet
const available = computed(() => (types.value ?? []).filter(x => !list.value.some(l => l.typeId === x.id)))
const picked = ref('')
const pickedAmount = ref(0)
watch(picked, () => (pickedAmount.value = typeOf(Number(picked.value))?.defaultAmount ?? 0))

function add() {
  const typeId = Number(picked.value)
  if (!typeId) return
  list.value.push({ typeId, amount: Number(pickedAmount.value) || 0 })
  picked.value = ''
}
const remove = (typeId: number) => (list.value = list.value.filter(l => l.typeId !== typeId))

const total = computed(() => (current.value?.items ?? []).reduce((a, i) => a + i.amount, 0))

const error = ref('')
const message = ref('')
const saving = ref(false)

async function save() {
  error.value = ''
  message.value = ''
  saving.value = true
  try {
    await $fetch(`/api/employees/${props.employeeId}/recurring-deductions`, {
      method: 'PUT',
      body: { items: list.value.filter(l => l.amount > 0) },
    })
    await refresh()
    message.value = t('recurring.saved')
    emit('saved')
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="card p-4">
    <div class="mb-1 flex items-center justify-between gap-2">
      <h3 class="font-bold text-slate-900">{{ t('recurring.title') }}</h3>
      <span v-if="current?.items.length" class="ltr-nums text-sm font-semibold text-rose-700">− {{ formatMoney(total, locale) }}</span>
    </div>
    <p class="mb-3 text-xs text-slate-500">{{ t('recurring.hint') }}</p>

    <AlertBox v-if="error" class="mb-3">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success" class="mb-3">{{ message }}</AlertBox>

    <!-- Read only -->
    <template v-if="!canEdit">
      <p v-if="!current?.items.length" class="text-sm text-slate-500">{{ t('recurring.none') }}</p>
      <ul v-else class="divide-y divide-slate-100 text-sm">
        <li v-for="i in current.items" :key="i.typeId" class="flex justify-between py-2">
          <span>{{ label(i) }}</span>
          <span class="ltr-nums">{{ formatMoney(i.amount, locale) }}</span>
        </li>
      </ul>
    </template>

    <!-- HR / IT -->
    <form v-else class="space-y-3" @submit.prevent="save">
      <p v-if="!types?.length" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {{ t('recurring.defineTypesFirst') }}
        <NuxtLink to="/admin/deduction-types" class="font-semibold underline">{{ t('nav.deductionTypes') }}</NuxtLink>
      </p>

      <!-- What he has -->
      <p v-if="types?.length && !list.length" class="text-sm text-slate-500">{{ t('recurring.none') }}</p>
      <ul v-if="list.length" class="space-y-2">
        <li v-for="l in list" :key="l.typeId" class="flex items-center gap-2">
          <span class="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{{ typeOf(l.typeId) ? label(typeOf(l.typeId)!) : '—' }}</span>
          <input v-model.number="l.amount" class="input w-32" type="number" min="0" step="0.001" :aria-label="t('recurring.amount')">
          <button type="button" class="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" :aria-label="t('recurring.removeOne')" @click="remove(l.typeId)">
            <AppIcon name="close" :size="18" />
          </button>
        </li>
      </ul>

      <!-- Pick another one from the list -->
      <div v-if="available.length" class="grid grid-cols-[1fr_auto] gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100 sm:grid-cols-[1fr_8rem_auto]">
        <div class="col-span-full sm:col-span-1">
          <label class="label" for="rd-pick">{{ t('recurring.pick') }}</label>
          <select id="rd-pick" v-model="picked" class="input">
            <option value="">{{ t('common.choose') }}</option>
            <option v-for="x in available" :key="x.id" :value="String(x.id)">{{ label(x) }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="rd-amount">{{ t('recurring.amount') }}</label>
          <input id="rd-amount" v-model.number="pickedAmount" class="input" type="number" min="0" step="0.001" :disabled="!picked">
        </div>
        <div class="flex items-end">
          <button type="button" class="btn-secondary w-full" :disabled="!picked" @click="add">{{ t('recurring.addToEmployee') }}</button>
        </div>
      </div>

      <div v-if="types?.length" class="border-t border-slate-100 pt-3">
        <button type="submit" class="btn-primary w-full" :disabled="saving">{{ t('recurring.save') }}</button>
      </div>
    </form>
  </div>
</template>
