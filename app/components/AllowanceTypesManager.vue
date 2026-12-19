<script setup lang="ts">
const { t } = useI18n()
const perms = usePermissions()
const apiError = useApiError()
interface AllowanceType { id: number, nameAr: string, nameEn: string, defaultAmount: number, used: number }
const { data: types, refresh } = await useFetch<AllowanceType[]>('/api/allowance-types', { key: 'allowance-types' })
const draft = reactive({ nameAr: '', nameEn: '', defaultAmount: 0 })
const edits = reactive<Record<number, { nameAr: string, nameEn: string, defaultAmount: number }>>({})
const field = (type: AllowanceType) => (edits[type.id] ??= { nameAr: type.nameAr, nameEn: type.nameEn, defaultAmount: type.defaultAmount })
const error = ref('')
const message = ref('')
const busy = ref(false)
async function run(action: () => Promise<unknown>) {
  error.value = ''; message.value = ''; busy.value = true
  try { await action(); await refresh(); for (const id of Object.keys(edits)) delete edits[Number(id)]; message.value = t('common.saved') }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
const add = () => run(async () => {
  await $fetch('/api/allowance-types', { method: 'POST', body: { ...draft, defaultAmount: Number(draft.defaultAmount) || 0 } })
  Object.assign(draft, { nameAr: '', nameEn: '', defaultAmount: 0 })
})
const save = (type: AllowanceType) => run(() => $fetch(`/api/allowance-types/${type.id}`, { method: 'PATCH', body: { ...field(type), defaultAmount: Number(field(type).defaultAmount) || 0 } }))
async function remove(type: AllowanceType) {
  if (!confirm(t('allowances.confirmDelete'))) return
  await run(() => $fetch(`/api/allowance-types/${type.id}`, { method: 'DELETE' }))
}
</script>

<template>
  <div class="card mt-4 space-y-4 p-5">
    <div><h2 class="font-bold text-slate-900">{{ t('allowances.typesTitle') }}</h2><p class="mt-1 text-xs text-slate-500">{{ t('allowances.typesHint') }}</p></div>
    <AlertBox v-if="error">{{ error }}</AlertBox>
    <AlertBox v-if="message" type="success">{{ message }}</AlertBox>
    <fieldset :disabled="!perms.canManage.value || busy" class="space-y-3">
      <div v-for="type in types" :key="type.id" class="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
        <div class="grid grid-cols-2 gap-2">
          <label class="label">{{ t('recurring.nameAr') }}<input v-model="field(type).nameAr" class="input mt-1" maxlength="100"></label>
          <label class="label">{{ t('recurring.nameEn') }}<input v-model="field(type).nameEn" class="input mt-1" dir="ltr" maxlength="100"></label>
          <label class="col-span-2 label">{{ t('recurring.defaultAmount') }}<input v-model.number="field(type).defaultAmount" class="input mt-1" type="number" min="0" step="0.001"></label>
        </div>
        <div v-if="perms.canManage.value" class="mt-2 flex items-center gap-2">
          <button type="button" class="btn-secondary" @click="save(type)">{{ t('common.save') }}</button>
          <button type="button" class="btn-ghost text-rose-600 disabled:opacity-40" :disabled="type.used > 0" :title="type.used ? t('allowances.inUse') : undefined" @click="remove(type)">{{ t('common.delete') }}</button>
          <span class="ms-auto text-xs text-slate-500">{{ t('allowances.usedBy', { n: type.used }) }}</span>
        </div>
      </div>
      <p v-if="!types?.length" class="text-sm text-slate-500">{{ t('allowances.noneDefined') }}</p>
      <form v-if="perms.canManage.value" class="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3" @submit.prevent="add">
        <label class="label">{{ t('recurring.nameAr') }}<input v-model="draft.nameAr" class="input mt-1" maxlength="100" required></label>
        <label class="label">{{ t('recurring.nameEn') }}<input v-model="draft.nameEn" class="input mt-1" dir="ltr" maxlength="100" required></label>
        <label class="col-span-2 label">{{ t('recurring.defaultAmount') }}<input v-model.number="draft.defaultAmount" class="input mt-1" type="number" min="0" step="0.001" required></label>
        <button type="submit" class="btn-primary col-span-2">{{ t('allowances.addType') }}</button>
      </form>
    </fieldset>
  </div>
</template>
