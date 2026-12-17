<script setup lang="ts">
defineProps<{ title: string, subtitle?: string, back?: string }>()
</script>

<template>
  <div class="mb-6 flex items-center gap-3 sm:mb-7">
    <NuxtLink
      v-if="back"
      :to="back"
      class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/80 transition hover:-translate-x-0.5 hover:bg-brand-50 hover:text-brand-700"
      :aria-label="$t('common.back')"
    >
      <AppIcon name="back" class="rtl:rotate-180" />
    </NuxtLink>
    <div class="min-w-0 flex-1">
      <h1 class="truncate text-2xl font-bold tracking-tight text-slate-900">{{ title }}</h1>
      <p v-if="subtitle" class="mt-0.5 text-sm text-slate-500">{{ subtitle }}</p>
    </div>
    <slot name="actions" />
  </div>
</template>
