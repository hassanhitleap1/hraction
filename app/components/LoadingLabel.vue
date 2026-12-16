<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <span class="inline-flex items-center justify-center gap-2" role="status" aria-live="polite">
    <span class="h-4 w-4 animate-spin rounded-full border-2 border-current/25 border-t-current" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>
