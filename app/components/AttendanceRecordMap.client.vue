<script setup lang="ts">
import 'leaflet/dist/leaflet.css'
import type { Map as LeafletMap, LayerGroup } from 'leaflet'
import type { GeoPointItem } from '~/composables/types'

type WorkArea = { name: string, latitude: number, longitude: number, radiusMeters: number }
const props = withDefaults(defineProps<{ checkIn: GeoPointItem | null, checkOut: GeoPointItem | null, areas?: WorkArea[] }>(), { areas: () => [] })
const { t } = useI18n()
const el = ref<HTMLDivElement>()
let map: LeafletMap | null = null
let markers: LayerGroup | null = null
let workAreas: LayerGroup | null = null
let L: typeof import('leaflet') | null = null

function draw() {
  if (!L || !map) return
  markers?.remove()
  workAreas?.remove()
  const points = [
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
    return circle
  })).addTo(map)
  for (const item of points) bounds.extend([item.point.latitude, item.point.longitude])
  if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 16, padding: [28, 28] })
  else map.setView([31.9539, 35.9106], 12)
}

onMounted(async () => {
  L = await import('leaflet')
  map = L.map(el.value!, { attributionControl: true, scrollWheelZoom: false }).setView([31.9539, 35.9106], 12)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
  draw()
})
onBeforeUnmount(() => map?.remove())
watch(() => [props.checkIn, props.checkOut, props.areas], draw, { deep: true })
</script>

<template>
  <div ref="el" class="mt-3 h-52 w-full overflow-hidden rounded-xl ring-1 ring-slate-200" />
</template>
