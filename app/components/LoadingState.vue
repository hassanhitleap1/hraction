<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <div class="flex min-h-32 items-center justify-center gap-3 px-4 py-8 text-sm font-medium text-brand-700" role="status" aria-live="polite">
    <span class="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" aria-hidden="true" />
    <span>{{ label }}</span>
  </div>
</template>
