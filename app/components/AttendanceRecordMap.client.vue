<script setup lang="ts">
import 'leaflet/dist/leaflet.css'
import type { Map as LeafletMap, LayerGroup } from 'leaflet'
import type { GeoPointItem } from '~/composables/types'

const props = defineProps<{ checkIn: GeoPointItem | null, checkOut: GeoPointItem | null }>()
const { t } = useI18n()
const el = ref<HTMLDivElement>()
let map: LeafletMap | null = null
let markers: LayerGroup | null = null
let L: typeof import('leaflet') | null = null

function draw() {
  if (!L || !map) return
  markers?.remove()
  const points = [
    ...(props.checkIn ? [{ point: props.checkIn, label: t('attendance.in'), color: '#059669' }] : []),
    ...(props.checkOut ? [{ point: props.checkOut, label: t('attendance.out'), color: '#e11d48' }] : []),
  ]
  markers = L.layerGroup(points.map(({ point, label, color }) =>
    L!.circleMarker([point.latitude, point.longitude], { radius: 8, color, fillColor: color, fillOpacity: 0.9, weight: 2 })
      .bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -8] }),
  )).addTo(map)
  if (points.length === 1) map.setView([points[0]!.point.latitude, points[0]!.point.longitude], 16)
  else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map(p => [p.point.latitude, p.point.longitude])), { maxZoom: 16, padding: [28, 28] })
}

onMounted(async () => {
  L = await import('leaflet')
  map = L.map(el.value!, { attributionControl: true, scrollWheelZoom: false }).setView([31.9539, 35.9106], 12)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
  draw()
})
onBeforeUnmount(() => map?.remove())
watch(() => [props.checkIn, props.checkOut], draw, { deep: true })
</script>

<template>
  <div ref="el" class="mt-3 h-52 w-full overflow-hidden rounded-xl ring-1 ring-slate-200" />
</template>
