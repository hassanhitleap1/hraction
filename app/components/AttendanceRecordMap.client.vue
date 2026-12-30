<script setup lang="ts">
import 'leaflet/dist/leaflet.css'
import type { Map as LeafletMap, LayerGroup } from 'leaflet'
import type { GeoPointItem } from '~/composables/types'

type WorkArea = { name: string, latitude: number, longitude: number, radiusMeters: number }
type CurrentPoint = { latitude: number, longitude: number }
const props = withDefaults(defineProps<{
  checkIn: GeoPointItem | null
  checkOut: GeoPointItem | null
  areas?: WorkArea[]
  currentPoint?: CurrentPoint | null
  personImage?: string | null
  canPunch?: boolean
  punchLabel?: string
  punching?: boolean
  statusLabel?: string
  proximityLabel?: string
}>(), { areas: () => [], currentPoint: null, personImage: null, canPunch: false, punchLabel: '', punching: false, statusLabel: '', proximityLabel: '' })
const emit = defineEmits<{ punch: [], requestLocation: [] }>()
const { t } = useI18n()
const el = ref<HTMLDivElement>()
const fullscreen = ref(false)
let map: LeafletMap | null = null
let markers: LayerGroup | null = null
let workAreas: LayerGroup | null = null
let L: typeof import('leaflet') | null = null
let disposed = false

function draw(fit = true) {
  if (!L || !map) return
  markers?.remove()
  workAreas?.remove()
  markers = null
  workAreas = null
  const points = [
    ...(props.currentPoint ? [{ point: props.currentPoint, label: t('attendance.myLocation'), color: props.canPunch ? '#059669' : '#2563eb' }] : []),
    ...(props.checkIn ? [{ point: props.checkIn, label: t('attendance.in'), color: '#059669' }] : []),
    ...(props.checkOut ? [{ point: props.checkOut, label: t('attendance.out'), color: '#e11d48' }] : []),
  ].filter(({ point }) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude))
  const bounds = L.latLngBounds([])

  // Attach the group first: Circle.getBounds() needs the map projection to be initialized.
  workAreas = L.layerGroup().addTo(map)
  for (const area of props.areas) {
    if (!Number.isFinite(area.latitude) || !Number.isFinite(area.longitude) || !Number.isFinite(area.radiusMeters) || area.radiusMeters <= 0) continue
    const circle = L.circle([area.latitude, area.longitude], { radius: area.radiusMeters, color: '#0284c7', weight: 2, fillColor: '#38bdf8', fillOpacity: 0.12 })
      .bindTooltip(area.name)
    workAreas.addLayer(circle)
    bounds.extend(circle.getBounds())
    const centre = L.circleMarker([area.latitude, area.longitude], { radius: 5, color: '#0369a1', fillColor: '#fff', fillOpacity: 1, weight: 3 })
      .bindTooltip(area.name, { direction: 'bottom' })
    workAreas.addLayer(centre)
  }

  markers = L.layerGroup(points.map(({ point, label, color }, index) => {
    if (label === t('attendance.myLocation')) {
      const content = document.createElement('div')
      content.className = 'live-person-marker'
      content.style.setProperty('--person-color', color)
      const pulse = document.createElement('span')
      pulse.className = 'live-person-pulse'
      content.append(pulse)
      if (props.personImage) {
        const avatar = document.createElement('img')
        avatar.className = 'live-person-avatar'
        avatar.src = props.personImage
        avatar.alt = ''
        content.append(avatar)
      }
      else {
        const person = document.createElement('span')
        person.className = 'live-person-fallback'
        person.setAttribute('aria-hidden', 'true')
        person.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0z"/></svg>'
        content.append(person)
      }
      const person = L!.marker([point.latitude, point.longitude], {
        icon: L!.divIcon({
          className: '',
          html: content,
          iconSize: [54, 54],
          iconAnchor: [27, 27],
        }),
        zIndexOffset: 1000,
      }).bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -38] })
      return person
    }
    return L!.circleMarker([point.latitude, point.longitude], { radius: index ? 8 : 9, color, fillColor: color, fillOpacity: 0.9, weight: 2 })
      .bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -8] })
  })).addTo(map)
  for (const item of points) bounds.extend([item.point.latitude, item.point.longitude])
  if (fit && props.currentPoint) map.setView([props.currentPoint.latitude, props.currentPoint.longitude], 19)
  else if (fit && props.areas.length) map.setView([props.areas[0]!.latitude, props.areas[0]!.longitude], 19)
  else if (fit && bounds.isValid()) map.fitBounds(bounds, { maxZoom: 20, padding: [28, 28] })
  else if (fit) map.setView([31.9539, 35.9106], 12)
}

onMounted(async () => {
  const leaflet = await import('leaflet')
  if (disposed || !el.value) return
  L = leaflet
  map = L.map(el.value!, { attributionControl: true, scrollWheelZoom: false }).setView([31.9539, 35.9106], 12)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
  draw()
})
onBeforeUnmount(() => {
  disposed = true
  map?.remove()
  map = null
  markers = null
  workAreas = null
  L = null
})
watch(() => [props.checkIn, props.checkOut, props.areas], () => draw(true), { deep: true })
watch(() => props.currentPoint, (point) => {
  draw(false)
  if (point) map?.panTo([point.latitude, point.longitude], { animate: true, duration: 0.45 })
}, { deep: true })
watch(fullscreen, async () => {
  await nextTick()
  requestAnimationFrame(() => map?.invalidateSize({ pan: false }))
})
</script>

<template>
  <div :class="fullscreen ? 'fixed inset-0 z-[1000] h-dvh w-screen bg-slate-100 p-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]' : 'relative mt-3 h-72 w-full overflow-hidden rounded-xl ring-1 ring-slate-200 sm:h-80'">
    <div ref="el" class="h-full w-full overflow-hidden rounded-xl" />
    <button type="button" class="absolute end-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[500] flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-slate-800 shadow-lg ring-1 ring-slate-300 hover:bg-slate-50" :aria-label="fullscreen ? t('attendance.closeMap') : t('attendance.openMapFullscreen')" @click="fullscreen = !fullscreen; if (fullscreen && !currentPoint) emit('requestLocation')">
      <AppIcon :name="fullscreen ? 'close' : 'expand'" :size="18" />
      {{ fullscreen ? t('attendance.closeMap') : t('attendance.openMapFullscreen') }}
    </button>
    <section v-if="fullscreen" class="absolute inset-x-2 bottom-2 z-[500] rounded-t-[1.75rem] rounded-b-2xl bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-[0_-8px_32px_rgba(15,23,42,.16)] sm:inset-x-auto sm:bottom-5 sm:end-5 sm:w-[26rem] sm:rounded-2xl sm:pb-4" aria-live="polite">
      <div class="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden" />
      <h2 class="text-lg font-bold text-slate-950">{{ t('attendance.myLocation') }}</h2>
      <p class="mt-2 rounded-xl px-3 py-3 text-sm font-semibold" :class="canPunch ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-700'">
        {{ statusLabel || t('attendance.waitingForLocation') }}
      </p>
      <p v-if="proximityLabel" class="mt-2 text-sm text-slate-600">{{ proximityLabel }}</p>
      <button type="button" class="btn-success mt-4 w-full" :disabled="!canPunch || punching" @click="emit('punch')">
        <AppIcon :name="punching ? 'pin' : 'check'" :class="{ 'animate-pulse': punching }" />
        {{ punching ? t('attendance.locating') : punchLabel }}
      </button>
    </section>
  </div>
</template>
