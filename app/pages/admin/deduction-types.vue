<script setup lang="ts">
// The deduction types screen: HR / IT define the kinds of monthly deduction (social security, health insurance,
// cafeteria…) once; they then appear as a dropdown list on each employee's page. The CEO only views.
definePageMeta({ roles: ['HR', 'IT', 'CEO'] })

const { t } = useI18n()
useHead({ title: () => t('nav.deductionTypes') })
</script>

<template>
  <div class="mx-auto max-w-lg">
    <PageHeader :title="t('nav.deductionTypes')" back="/" />
    <DeductionTypesManager class="!mt-0" />
  </div>
</template>
