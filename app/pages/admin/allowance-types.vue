<script setup lang="ts">
definePageMeta({ roles: ['HR', 'IT', 'CEO'] })
const { t } = useI18n()
useHead({ title: () => t('allowances.typesTitle') })
</script>

<template>
  <div class="mx-auto max-w-lg">
    <PageHeader :title="t('allowances.typesTitle')" back="/" />
    <AllowanceTypesManager class="!mt-0" />
  </div>
</template>
