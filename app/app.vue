<script setup lang="ts">
const { locale, locales } = useI18n()

// <html lang dir> follows the selected language (Arabic = RTL, English = LTR)
const dir = computed(() => {
  const current = (locales.value as { code: string, dir?: string }[]).find(l => l.code === locale.value)
  return current?.dir ?? 'rtl'
})

useHead({
  htmlAttrs: { lang: locale, dir },
})
</script>

<template>
  <NuxtLoadingIndicator color="#0f4c5c" error-color="#dc2626" :height="3" :duration="250" :throttle="120" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
