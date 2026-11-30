<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.notifications') })

interface NotificationItem {
  id: number
  type: string
  data: Record<string, unknown> | null
  link: string | null
  read: boolean
  createdAt: string
}

const { data, refresh } = await useFetch<{ unread: number, items: NotificationItem[] }>('/api/notifications', {
  key: 'notifications',
})
const { text, style } = useNotificationDisplay()

async function open(n: NotificationItem) {
  if (!n.read) await $fetch('/api/notifications/read', { method: 'POST', body: { ids: [n.id] } })
  if (n.link) await navigateTo(n.link)
  else await refresh()
}

async function readAll() {
  await $fetch('/api/notifications/read', { method: 'POST', body: {} })
  await refresh()
  await refreshNuxtData('unread')
}
</script>

<template>
  <div class="mx-auto max-w-lg">
    <PageHeader :title="t('nav.notifications')" back="/">
      <template v-if="data?.unread" #actions>
        <button type="button" class="btn-ghost text-brand-700" @click="readAll">{{ t('notifications.readAll') }}</button>
      </template>
    </PageHeader>

    <EmptyState v-if="!data?.items.length" icon="bell" :text="t('notifications.empty')" />
    <div v-else class="card divide-y divide-slate-100">
      <button
        v-for="n in data.items"
        :key="n.id"
        type="button"
        class="flex w-full items-start gap-3 p-4 text-start hover:bg-slate-50"
        :class="{ 'bg-brand-50/50': !n.read }"
        @click="open(n)"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" :class="style(n.type).color">
          <AppIcon :name="style(n.type).icon" :size="20" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm" :class="n.read ? 'text-slate-600' : 'font-semibold text-slate-900'">{{ text(n) }}</span>
          <span v-if="n.data?.comment" class="mt-0.5 block text-xs text-slate-500">“{{ n.data.comment }}”</span>
          <span class="ltr-nums mt-1 block text-xs text-slate-400">{{ formatDateTime(n.createdAt) }}</span>
        </span>
        <span v-if="!n.read" class="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent-500" />
      </button>
    </div>
  </div>
</template>
