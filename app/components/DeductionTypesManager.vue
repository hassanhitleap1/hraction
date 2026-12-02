<script setup lang="ts">
// Settings: the kinds of monthly deduction (social security, health insurance, cafeteria…) and their default amount.
// HR / IT add, rename and delete them; the CEO only views.
const { t } = useI18n()
const perms = usePermissions()
const apiError = useApiError()

interface DeductionType { id: number, nameAr: string, nameEn: string, defaultAmount: number, used: number }

const { data: types, refresh } = await useFetch<DeductionType[]>('/api/deduction-types', { key: 'deduction-types' })

const error = ref('')
const message = ref('')
const busy = ref(false)
const draft = reactive({ nameAr: '', nameEn: '', defaultAmount: 0 })
// Edits of existing rows, by id (only what was changed)
const edits = reactive<Record<number, { nameAr: string, nameEn: string, defaultAmount: number }>>({})
const field = (type: DeductionType) => (edits[type.id] ??= { nameAr: type.nameAr, nameEn: type.nameEn, defaultAmount: type.defaultAmount })

async function run(action: () => Promise<unknown>, done?: string) {
  error.value = ''
  message.value = ''
  busy.value = true
  try {
    await action()
    await refresh()
    for (const id of Object.keys(edits)) delete edits[Number(id)]
    if (done) message.value = done
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    busy.value = false
  }
}

const body = (v: { nameAr: string, nameEn: string, defaultAmount: number }) => ({
  nameAr: v.nameAr,
  nameEn: v.nameEn,
  defaultAmount: Number(v.defaultAmount) || 0,
})

const add = () => run(async () => {
  await $fetch('/api/deduction-types', { method: 'POST', body: body(draft) })
  Object.assign(draft, { nameAr: '', nameEn: '', defaultAmount: 0 })
}, t('common.saved'))
const typeUrl = (type: DeductionType): string => `/api/deduction-types/${type.id}`
const save = (type: DeductionType) => run(async () => {
  await $fetch(typeUrl(type), { method: 'PATCH', body: body(field(type)) })
}, t('common.saved'))
const remove = (type: DeductionType) => {
  if (!confirm(t('recurring.confirmDeleteType'))) return
  return run(async () => {
    await $fetch(typeUrl(type), { method: 'DELETE' })
  })
}
</script>

<template>
  <div class="card mt-4 space-y-4 p-5">
    <div>
      <h2 class="font-bold text-slate-900">{{ t('recurring.typesTitle') }}</h2>
      <p class="mt-1 text-xs text-slate-500">{{ t('recurring.typesHint') }}</p>
    </div>

    <AlertBox v-if="error">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success">{{ message }}</AlertBox>

    <fieldset :disabled="!perms.canManage.value || busy" class="space-y-3">
      <div v-for="type in types" :key="type.id" class="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="label" :for="`ar-${type.id}`">{{ t('recurring.nameAr') }}</label>
            <input :id="`ar-${type.id}`" v-model="field(type).nameAr" class="input" maxlength="100">
          </div>
          <div>
            <label class="label" :for="`en-${type.id}`">{{ t('recurring.nameEn') }}</label>
            <input :id="`en-${type.id}`" v-model="field(type).nameEn" class="input" dir="ltr" maxlength="100">
          </div>
          <div class="col-span-2">
            <label class="label" :for="`amt-${type.id}`">{{ t('recurring.defaultAmount') }}</label>
            <input :id="`amt-${type.id}`" v-model.number="field(type).defaultAmount" class="input" type="number" min="0" step="0.001">
          </div>
        </div>
        <div v-if="perms.canManage.value" class="mt-2 flex items-center gap-2">
          <button type="button" class="btn-secondary" @click="save(type)">{{ t('common.save') }}</button>
          <button
            type="button"
            class="btn-ghost text-rose-600 disabled:opacity-40"
            :disabled="type.used > 0"
            :title="type.used > 0 ? t('recurring.inUseHint') : undefined"
            @click="remove(type)"
          >{{ t('common.delete') }}</button>
          <span class="ms-auto text-xs text-slate-500">{{ t('recurring.usedBy', { n: type.used }) }}</span>
        </div>
      </div>
      <p v-if="!types?.length" class="text-sm text-slate-500">{{ t('recurring.noTypes') }}</p>

      <form v-if="perms.canManage.value" class="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3" @submit.prevent="add">
        <div>
          <label class="label" for="new-ar">{{ t('recurring.nameAr') }}</label>
          <input id="new-ar" v-model="draft.nameAr" class="input" maxlength="100" required>
        </div>
        <div>
          <label class="label" for="new-en">{{ t('recurring.nameEn') }}</label>
          <input id="new-en" v-model="draft.nameEn" class="input" dir="ltr" maxlength="100" required>
        </div>
        <div class="col-span-2">
          <label class="label" for="new-amount">{{ t('recurring.defaultAmount') }}</label>
          <input id="new-amount" v-model.number="draft.defaultAmount" class="input" type="number" min="0" step="0.001" required>
        </div>
        <button type="submit" class="btn-primary col-span-2">{{ t('recurring.addType') }}</button>
      </form>
    </fieldset>
  </div>
</template>
