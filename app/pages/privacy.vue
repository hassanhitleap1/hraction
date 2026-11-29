<script setup lang="ts">
// Public privacy policy — Google Play and the App Store ask for its address.
definePageMeta({ layout: false })

const { t, locale, setLocale } = useI18n()
useHead({ title: () => t('privacy.title') })

const sections = ['data', 'phone', 'use', 'sharing', 'contact'] as const
const toggle = () => setLocale(locale.value === 'ar' ? 'en' : 'ar')
</script>

<template>
  <div class="min-h-dvh bg-slate-50 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
    <div class="mx-auto max-w-2xl">
      <div class="mb-4 flex items-center justify-between gap-3">
        <NuxtLink to="/" class="btn-ghost text-brand-700">
          <AppIcon name="back" :size="18" class="rtl:rotate-180" />{{ t('common.back') }}
        </NuxtLink>
        <button type="button" class="btn-ghost text-brand-700" @click="toggle">
          <AppIcon name="globe" :size="18" />{{ locale === 'ar' ? 'English' : 'العربية' }}
        </button>
      </div>

      <article class="card space-y-5 p-5 leading-relaxed text-slate-700">
        <h1 class="text-2xl font-bold text-slate-900">{{ t('privacy.title') }}</h1>
        <p>{{ t('privacy.intro') }}</p>
        <section v-for="s in sections" :key="s">
          <h2 class="mb-1 font-bold text-slate-900">{{ t(`privacy.${s}Title`) }}</h2>
          <p class="text-sm">{{ t(`privacy.${s}`) }}</p>
        </section>
      </article>
    </div>
  </div>
</template>
