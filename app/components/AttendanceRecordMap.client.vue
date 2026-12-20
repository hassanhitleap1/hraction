<script setup lang="ts">
import 'leaflet/dist/leaflet.css'
import type { Map as LeafletMap, LayerGroup } from 'leaflet'
import type { GeoPointItem } from '~/composables/types'

type WorkArea = { name: string, latitude: number, longitude: number, radiusMeters: number }
type CurrentPoint = { latitude: number, longitude: number }
const props = withDefaults(defineProps<{ checkIn: GeoPointItem | null, checkOut: GeoPointItem | null, areas?: WorkArea[], currentPoint?: CurrentPoint | null }>(), { areas: () => [], currentPoint: null })
const { t } = useI18n()
const el = ref<HTMLDivElement>()
const fullscreen = ref(false)
let map: LeafletMap | null = null
let markers: LayerGroup | null = null
let workAreas: LayerGroup | null = null
let L: typeof import('leaflet') | null = null

function draw(fit = true) {
  if (!L || !map) return
  markers?.remove()
  workAreas?.remove()
  const points = [
    ...(props.currentPoint ? [{ point: props.currentPoint, label: t('attendance.myLocation'), color: '#2563eb' }] : []),
    ...(props.checkIn ? [{ point: props.checkIn, label: t('attendance.in'), color: '#059669' }] : []),
    ...(props.checkOut ? [{ point: props.checkOut, label: t('attendance.out'), color: '#e11d48' }] : []),
  ]
  markers = L.layerGroup(points.map(({ point, label, color }) =>
    L!.circleMarker([point.latitude, point.longitude], { radius: 8, color, fillColor: color, fillOpacity: 0.9, weight: 2 })
      .bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -8] }),
  )).addTo(map)
  const bounds = L.latLngBounds([])
  workAreas = L.layerGroup(props.areas.map((area) => {
    const circle = L!.circle([area.latitude, area.longitude], { radius: area.radiusMeters, color: '#0284c7', weight: 2, fillColor: '#38bdf8', fillOpacity: 0.12 })
      .bindTooltip(area.name)
    bounds.extend(circle.getBounds())
    const centre = L!.circleMarker([area.latitude, area.longitude], { radius: 5, color: '#0369a1', fillColor: '#fff', fillOpacity: 1, weight: 3 })
      .bindTooltip(area.name, { direction: 'bottom' })
    return L!.layerGroup([circle, centre])
  })).addTo(map)
  for (const item of points) bounds.extend([item.point.latitude, item.point.longitude])
  if (fit && props.currentPoint) map.setView([props.currentPoint.latitude, props.currentPoint.longitude], 20)
  else if (fit && props.areas.length) map.setView([props.areas[0]!.latitude, props.areas[0]!.longitude], 20)
  else if (fit && bounds.isValid()) map.fitBounds(bounds, { maxZoom: 20, padding: [28, 28] })
  else if (fit) map.setView([31.9539, 35.9106], 12)
}

onMounted(async () => {
  L = await import('leaflet')
  map = L.map(el.value!, { attributionControl: true, scrollWheelZoom: false }).setView([31.9539, 35.9106], 12)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
  draw()
})
onBeforeUnmount(() => map?.remove())
watch(() => [props.checkIn, props.checkOut, props.areas], () => draw(true), { deep: true })
watch(() => props.currentPoint, () => draw(true), { deep: true })
watch(fullscreen, async () => {
  await nextTick()
  requestAnimationFrame(() => map?.invalidateSize({ pan: false }))
})
</script>

<template>
  <div :class="fullscreen ? 'fixed inset-0 z-[1000] h-dvh w-screen bg-white p-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]' : 'relative mt-3 h-72 w-full overflow-hidden rounded-xl ring-1 ring-slate-200 sm:h-80'">
    <div ref="el" class="h-full w-full overflow-hidden rounded-xl" />
    <button type="button" class="absolute end-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[500] flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-slate-800 shadow-lg ring-1 ring-slate-300 hover:bg-slate-50" :aria-label="fullscreen ? t('attendance.closeMap') : t('attendance.openMapFullscreen')" @click="fullscreen = !fullscreen">
      <AppIcon :name="fullscreen ? 'close' : 'pin'" :size="18" />
      {{ fullscreen ? t('attendance.closeMap') : t('attendance.openMapFullscreen') }}
    </button>
  </div>
</template>
