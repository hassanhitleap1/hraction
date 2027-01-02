<script setup lang="ts">
const props = defineProps<{ fromTime: string, toTime: string }>()
const emit = defineEmits<{
  'update:fromTime': [value: string]
  'update:toTime': [value: string]
}>()

const { t } = useI18n()
const activeEnd = ref<'from' | 'to'>('from')
const dialMode = ref<'hour' | 'minute'>('hour')
const hourValues = Array.from({ length: 12 }, (_, index) => index + 1)
const minuteValues = Array.from({ length: 12 }, (_, index) => index * 5)

const currentTime = computed(() => activeEnd.value === 'from' ? props.fromTime : props.toTime)
const parsedTime = computed(() => {
  const [hour = 9, minute = 0] = currentTime.value.split(':').map(Number)
  const safeHour = Number.isFinite(hour) ? Math.min(23, Math.max(0, hour)) : 9
  const safeMinute = Number.isFinite(minute) ? Math.min(59, Math.max(0, minute)) : 0
  return { hour24: safeHour, hour12: safeHour % 12 || 12, minute: safeMinute, period: safeHour < 12 ? 'AM' : 'PM' }
})
const displayTime = (time: string) => {
  const [hour = 0, minute = 0] = time.split(':').map(Number)
  return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}
const activeValue = computed(() => dialMode.value === 'hour' ? parsedTime.value.hour12 : parsedTime.value.minute)

function position(value: number) {
  const angle = (dialMode.value === 'hour' ? value % 12 : value / 5) * 30 - 90
  const radians = angle * Math.PI / 180
  const radius = dialMode.value === 'hour' ? 34 : 38
  return { left: `${50 + Math.cos(radians) * radius}%`, top: `${50 + Math.sin(radians) * radius}%` }
}

const hand = computed(() => {
  const value = dialMode.value === 'hour' ? parsedTime.value.hour12 : parsedTime.value.minute / 5
  const angle = (value % 12) * 30 - 90
  const radians = angle * Math.PI / 180
  const radius = dialMode.value === 'hour' ? 30 : 35
  return { x: 50 + Math.cos(radians) * radius, y: 50 + Math.sin(radians) * radius }
})

function updateTime(hour24: number, minute: number) {
  const value = `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  if (activeEnd.value === 'from') emit('update:fromTime', value)
  else emit('update:toTime', value)
}

function chooseHour(hour12: number) {
  const hour24 = hour12 % 12 + (parsedTime.value.period === 'PM' ? 12 : 0)
  updateTime(hour24, parsedTime.value.minute)
  dialMode.value = 'minute'
}

function chooseMinute(minute: number) {
  updateTime(parsedTime.value.hour24, minute)
}

function choosePeriod(period: 'AM' | 'PM') {
  const hour12 = parsedTime.value.hour12 % 12
  updateTime(hour12 + (period === 'PM' ? 12 : 0), parsedTime.value.minute)
}

function selectEnd(end: 'from' | 'to') {
  activeEnd.value = end
  dialMode.value = 'hour'
}
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4" :aria-label="t('requests.timeRange')">
    <div class="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 p-1">
      <button
        type="button"
        class="flex min-h-12 flex-col items-center justify-center rounded-lg px-2 text-sm transition"
        :class="activeEnd === 'from' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'"
        :aria-pressed="activeEnd === 'from'"
        @click="selectEnd('from')"
      >
        <span class="text-xs">{{ t('requests.fromTime') }}</span>
        <span class="font-bold ltr-nums">{{ displayTime(fromTime) }}</span>
      </button>
      <button
        type="button"
        class="flex min-h-12 flex-col items-center justify-center rounded-lg px-2 text-sm transition"
        :class="activeEnd === 'to' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'"
        :aria-pressed="activeEnd === 'to'"
        @click="selectEnd('to')"
      >
        <span class="text-xs">{{ t('requests.toTime') }}</span>
        <span class="font-bold ltr-nums">{{ displayTime(toTime) }}</span>
      </button>
    </div>

    <div class="mt-3 flex items-center justify-between gap-3">
      <p class="text-sm font-semibold text-slate-700">{{ t(dialMode === 'hour' ? 'requests.chooseHour' : 'requests.chooseMinute') }}</p>
      <div class="flex items-center gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-200">
        <button type="button" class="min-h-9 min-w-11 rounded-md px-2 text-xs font-bold" :class="parsedTime.period === 'AM' ? 'bg-brand-50 text-brand-700' : 'text-slate-500'" :aria-pressed="parsedTime.period === 'AM'" @click="choosePeriod('AM')">AM</button>
        <button type="button" class="min-h-9 min-w-11 rounded-md px-2 text-xs font-bold" :class="parsedTime.period === 'PM' ? 'bg-brand-50 text-brand-700' : 'text-slate-500'" :aria-pressed="parsedTime.period === 'PM'" @click="choosePeriod('PM')">PM</button>
      </div>
    </div>

    <div class="mx-auto mt-3 aspect-square w-full max-w-72 rounded-full bg-white p-2 shadow-inner ring-1 ring-slate-200">
      <div class="relative h-full w-full rounded-full bg-slate-50">
        <svg class="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="2.5" class="fill-brand-600" />
          <line x1="50" y1="50" :x2="hand.x" :y2="hand.y" class="stroke-brand-500" stroke-width="1.2" />
        </svg>
        <button
          v-for="value in (dialMode === 'hour' ? hourValues : minuteValues)"
          :key="`${dialMode}-${value}`"
          type="button"
          class="absolute z-10 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-sm font-semibold tabular-nums transition"
          :class="activeValue === value ? 'bg-brand-600 text-white shadow-md' : 'text-slate-700 hover:bg-brand-50 hover:text-brand-700'"
          :style="position(value)"
          :aria-label="dialMode === 'hour' ? `${String(value).padStart(2, '0')} ${parsedTime.period}` : `${String(value).padStart(2, '0')} minutes`"
          :aria-pressed="activeValue === value"
          @click="dialMode === 'hour' ? chooseHour(value) : chooseMinute(value)"
        >
          {{ dialMode === 'hour' ? String(value).padStart(2, '0') : String(value).padStart(2, '0') }}
        </button>
        <div class="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg bg-white/90 px-2 py-1 text-xs font-bold text-slate-800 shadow-sm">
          <span class="ltr-nums">{{ displayTime(currentTime) }}</span>
        </div>
      </div>
    </div>
</section>
</template>
