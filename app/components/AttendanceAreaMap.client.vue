<script setup lang="ts">
// Map of the attendance areas (OpenStreetMap). A tap moves the centre of the area being edited.
import 'leaflet/dist/leaflet.css'
import type { Circle, CircleMarker, LayerGroup, Map as LeafletMap } from 'leaflet'
import type { AttendanceLocationItem } from '~/composables/types'

const props = defineProps<{
  areas: AttendanceLocationItem[]
  /** The area being added / edited (null = none) */
  editing: { id: number | null, latitude: number | null, longitude: number | null, radiusMeters: number } | null
}>()
const emit = defineEmits<{ pick: [point: { latitude: number, longitude: number }] }>()

const AMMAN: [number, number] = [31.9539, 35.9106]
const el = ref<HTMLDivElement>()
let map: LeafletMap | null = null
let others: LayerGroup | null = null
let circle: Circle | null = null
let centre: CircleMarker | null = null
let L: typeof import('leaflet') | null = null

function drawOthers() {
  if (!L || !map) return
  others?.remove()
  others = L.layerGroup(
    props.areas
      .filter(a => a.id !== props.editing?.id)
      .map(a => L!.circle([a.latitude, a.longitude], {
        radius: a.radiusMeters,
        color: a.isActive ? '#0f766e' : '#94a3b8',
        weight: 2,
        fillOpacity: 0.12,
      }).bindTooltip(a.name)),
  ).addTo(map)
}

function drawEditing(fly = false) {
  if (!L || !map) return
  circle?.remove()
  centre?.remove()
  circle = centre = null
  const e = props.editing
  if (!e || e.latitude === null || e.longitude === null) return
  const at: [number, number] = [e.latitude, e.longitude]
  circle = L.circle(at, { radius: e.radiusMeters, color: '#e11d48', weight: 2, fillOpacity: 0.18 }).addTo(map)
  centre = L.circleMarker(at, { radius: 6, color: '#e11d48', fillColor: '#fff', fillOpacity: 1, weight: 3 }).addTo(map)
  if (fly) map.fitBounds(circle.getBounds(), { maxZoom: 18, padding: [24, 24] })
}

function fitAll() {
  if (!L || !map) return
  const validAreas = props.areas.filter(a => Number.isFinite(a.latitude) && Number.isFinite(a.longitude) && Number.isFinite(a.radiusMeters) && a.radiusMeters > 0)
  if (!validAreas.length) return
  // Circle.getBounds() projects its radius through the map, so the circle must
  // be attached before asking Leaflet for its bounds.
  const bounds = L.latLngBounds([])
  for (const area of validAreas) {
    const circle = L.circle([area.latitude, area.longitude], { radius: area.radiusMeters }).addTo(map)
    bounds.extend(circle.getBounds())
    circle.remove()
  }
  map.fitBounds(bounds, { maxZoom: 17, padding: [24, 24] })
}

onMounted(async () => {
  L = await import('leaflet')
  map = L.map(el.value!, { attributionControl: true }).setView(AMMAN, 12)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  }).addTo(map)
  map.on('click', (ev) => {
    if (props.editing) emit('pick', { latitude: +ev.latlng.lat.toFixed(6), longitude: +ev.latlng.lng.toFixed(6) })
  })
  drawOthers()
  drawEditing()
  if (props.editing?.latitude != null) drawEditing(true)
  else fitAll()
})

onBeforeUnmount(() => map?.remove())

watch(() => props.areas, () => drawOthers(), { deep: true })
watch(() => props.editing?.id, () => {
  drawOthers()
  drawEditing(true)
})
watch(() => [props.editing?.latitude, props.editing?.longitude], (now, before) => drawEditing(before?.[0] == null && now[0] != null))
watch(() => props.editing?.radiusMeters, () => circle?.setRadius(props.editing?.radiusMeters ?? 0))

/** Centre the map on a point (e.g. "use my location"). */
defineExpose({ fitEditing: () => drawEditing(true) })
</script>

<template>
  <div ref="el" class="h-72 w-full overflow-hidden rounded-xl ring-1 ring-slate-200 sm:h-96" :class="{ 'cursor-crosshair': editing }" />
</template>
