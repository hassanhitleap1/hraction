<script setup lang="ts">
// The deduction types screen: HR / IT define the kinds of monthly deduction (social security, health insurance,
// cafeteria…) once; they then appear as a dropdown list on each employee's page. The CEO only views.
definePageMeta({ layout: 'default', roles: ['HR', 'IT', 'CEO'] })

const { t } = useI18n()
useHead({ title: () => t('nav.deductionTypes') })
</script>

<template>
  <div class="admin-config-page">
    <DeductionTypesManager class="!mt-0" />
  </div>
</template>
