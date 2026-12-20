<script setup lang="ts">
defineProps<{ title: string, subtitle?: string, back?: string }>()
</script>

<template>
  <div class="mb-6 flex flex-wrap items-center gap-3 border-b border-slate-200/80 pb-5 sm:mb-8 sm:pb-6">
    <NuxtLink
      v-if="back"
      :to="back"
      class="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/80 transition hover:bg-brand-50 hover:text-brand-800"
      :aria-label="$t('common.back')"
    >
      <AppIcon name="back" class="rtl:rotate-180" />
    </NuxtLink>
    <div class="min-w-0 flex-1">
      <h1 class="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{{ title }}</h1>
      <p v-if="subtitle" class="mt-1.5 text-sm leading-6 text-slate-600">{{ subtitle }}</p>
    </div>
    <slot name="actions" />
  </div>
</template>
