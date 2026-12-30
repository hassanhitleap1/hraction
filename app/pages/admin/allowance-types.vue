<script setup lang="ts">
definePageMeta({ layout: 'default', roles: ['HR', 'IT', 'CEO'] })
const { t } = useI18n()
useHead({ title: () => t('allowances.typesTitle') })
</script>

<template>
  <div class="admin-config-page">
    <AllowanceTypesManager class="!mt-0" />
  </div>
</template>
