<script setup lang="ts">
// Checks for new notifications every POLL_SECONDS (only while the page is visible), keeps the bell badge
// up to date (shared 'unread' data) and pops up what just arrived. A tap opens the screen it is about.
import { POLL_SECONDS, pickNewNotifications, type SeenNotifications } from '#shared/business/liveNotifications'
import type { NotificationView } from '~/composables/useNotificationDisplay'

const SHOW_MS = 8000

const { t } = useI18n()
const { text, style } = useNotificationDisplay()
const route = useRoute()
const playSound = useNotificationSound()

const { data, refresh } = useFetch<{ userId: number, unread: number, latest: NotificationView[] }>('/api/notifications/unread-count', {
  key: 'unread',
})

// Kept outside the component, so changing layout does not show the same pop-ups again
const seen = useState<SeenNotifications | null>('seenNotifications', () => null)
const popups = ref<NotificationView[]>([])
const timers = new Set<ReturnType<typeof setTimeout>>()
const dismiss = (id: number) => (popups.value = popups.value.filter(n => n.id !== id))

let timer: ReturnType<typeof setInterval> | undefined
const check = () => {
  if (document.visibilityState === 'visible') refresh()
}

watch(() => route.fullPath, () => refresh())

onMounted(() => {
  watch(data, (value) => {
    if (!value?.latest) return
    const result = pickNewNotifications(seen.value, value.userId, value.latest)
    seen.value = result.seen
    if (!result.fresh.length) return
    popups.value = [...popups.value, ...result.fresh].slice(-3)
    playSound()
    for (const n of result.fresh) {
      const id = setTimeout(() => {
        timers.delete(id)
        dismiss(n.id)
      }, SHOW_MS)
      timers.add(id)
    }
    // Lists that are open right now
    refreshNuxtData(['notifications', 'home-announcements'])
  }, { immediate: true })

  timer = setInterval(check, POLL_SECONDS * 1000)
  document.addEventListener('visibilitychange', check)
})

onBeforeUnmount(() => {
  clearInterval(timer)
  timers.forEach(clearTimeout)
  document.removeEventListener('visibilitychange', check)
})

async function open(n: NotificationView) {
  dismiss(n.id)
  await $fetch('/api/notifications/read', { method: 'POST', body: { ids: [n.id] } }).catch(() => {})
  if (n.link) await navigateTo(n.link)
  await refresh()
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[60] flex flex-col items-center gap-2 px-4"
    aria-live="polite"
  >
    <TransitionGroup
      enter-active-class="transition duration-200"
      leave-active-class="transition duration-200"
      enter-from-class="-translate-y-2 opacity-0"
      leave-to-class="-translate-y-2 opacity-0"
    >
      <div
        v-for="n in popups"
        :key="n.id"
        class="pointer-events-auto flex w-full max-w-sm items-start gap-1 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200"
      >
        <button type="button" class="flex min-w-0 flex-1 items-start gap-3 p-1 text-start" @click="open(n)">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" :class="style(n.type).color">
            <AppIcon :name="style(n.type).icon" :size="20" />
          </span>
          <span class="min-w-0 flex-1 self-center text-sm font-semibold text-slate-900">{{ text(n) }}</span>
        </button>
        <button type="button" class="rounded-lg p-2 text-slate-400 hover:bg-slate-100" :aria-label="t('common.close')" @click="dismiss(n.id)">
          <AppIcon name="close" :size="18" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
