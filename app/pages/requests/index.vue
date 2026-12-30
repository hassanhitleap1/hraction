<script setup lang="ts">
import type { RequestItem } from '~/composables/types'
const { t } = useI18n()
const { data: me } = await useMe()
const { data: items, pending } = await useFetch<RequestItem[]>('/api/requests', { query: { scope: 'mine' }, default: () => [] })
const tab = ref<'VACATION' | 'ADVANCE'>('VACATION')
const visibleItems = computed(() => (items.value ?? []).filter(item => item.kind === tab.value || (tab.value === 'VACATION' && item.kind === 'HOURLY_LEAVE')))
const leaveBalance = computed(() => me.value?.user.showAnnualBalance ? me.value.balances.annual.remaining : null)
</script>
<template>
  <div class="mx-auto max-w-2xl space-y-4">
    <PageHeader :title="t('requests.homeTitle')" :subtitle="t('requests.homeHint')" back="/" />
    <div v-if="leaveBalance !== null" class="rounded-3xl bg-gradient-to-br from-sky-500 to-indigo-600 p-5 text-white shadow-sm">
      <p class="text-sm text-white/80">{{ t('requests.annualBalance') }}</p>
      <p class="mt-1 text-3xl font-bold">{{ leaveBalance }} <span class="text-base font-medium">{{ t('requests.daysUnit') }}</span></p>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <NuxtLink to="/requests/vacation/new" class="card flex min-h-14 items-center justify-center gap-2 font-semibold"><AppIcon name="vacation" :size="19" />{{ t('kinds.VACATION') }}</NuxtLink>
      <NuxtLink to="/requests/hourly-leave/new" class="card flex min-h-14 items-center justify-center gap-2 font-semibold"><AppIcon name="leave" :size="19" />{{ t('kinds.HOURLY_LEAVE') }}</NuxtLink>
    </div>
    <div class="flex gap-1 rounded-2xl bg-slate-200/70 p-1">
      <button class="tab flex-1" :class="{ 'tab-active': tab === 'VACATION' }" @click="tab = 'VACATION'">{{ t('kinds.VACATION_plural') }} ({{ items?.filter(i => i.kind === 'VACATION' || i.kind === 'HOURLY_LEAVE').length ?? 0 }})</button>
      <button class="tab flex-1" :class="{ 'tab-active': tab === 'ADVANCE' }" @click="tab = 'ADVANCE'">{{ t('kinds.ADVANCE_plural') }} ({{ items?.filter(i => i.kind === 'ADVANCE').length ?? 0 }})</button>
    </div>
    <NuxtLink v-if="tab === 'ADVANCE'" to="/requests/advance/new" class="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-400 bg-amber-50 font-semibold text-amber-800"><AppIcon name="plus" :size="18" />{{ t('requests.new.ADVANCE') }}</NuxtLink>
    <LoadingState v-if="pending" :label="t('common.loading')" />
    <EmptyState v-else-if="!visibleItems.length" icon="inbox" :text="t('requests.empty')" />
    <div v-else class="space-y-3"><RequestCard v-for="item in visibleItems" :key="item.id" :request="item" /></div>
  </div>
</template>
