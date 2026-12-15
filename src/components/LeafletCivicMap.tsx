import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { getEffectiveSlhsStatus } from '@/lib/slhs'
import type { CivicMapKitchen } from './SemarangCivicMap'

export function LeafletCivicMap({ kitchens, selectedKitchen, onSelectKitchen, nowMs, apiKey, onError }: {
  kitchens: CivicMapKitchen[]
  selectedKitchen: CivicMapKitchen
  onSelectKitchen: (id: CivicMapKitchen['_id']) => void
  nowMs: number
  apiKey: string
  onError: () => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!container.current) return
    const map = L.map(container.current, { scrollWheelZoom: false, zoomControl: false }).setView([-7.04, 110.42], 11)
    L.control.zoom({ position: 'topright' }).addTo(map)
    const tiles = L.tileLayer(`https://api.maptiler.com/maps/streets-v2-light/{z}/{x}/{y}.png?key=${encodeURIComponent(apiKey)}`, {
      attribution: '&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
      tileSize: 512,
      zoomOffset: -1,
    }).addTo(map)
    tiles.on('tileerror', onError)
    mapRef.current = map
    setReady(true)
    return () => { mapRef.current = null; map.remove() }
  }, [apiKey, onError])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const layer = L.layerGroup().addTo(map)
    for (const school of selectedKitchen.assignedSchools) {
      if (!Number.isFinite(school.lat) || !Number.isFinite(school.lng)) continue
      L.polyline([[selectedKitchen.lat, selectedKitchen.lng], [school.lat, school.lng]], { color: '#1f4f7a', weight: 2, opacity: 0.7, dashArray: '4 4', interactive: false }).addTo(layer)
      const tooltip = document.createElement('span')
      tooltip.textContent = school.name
      L.circleMarker([school.lat, school.lng], { radius: 5, color: '#0f2942', weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(tooltip).addTo(layer)
    }
    for (const kitchen of kitchens) {
      if (!Number.isFinite(kitchen.lat) || !Number.isFinite(kitchen.lng)) continue
      const valid = getEffectiveSlhsStatus(kitchen.slhsStatus, kitchen.slhsExpiresAt, nowMs) === 'VALID'
      const hold = ['HOLD_VERIFICATION', 'HOLD_EXPIRED', 'OFFICIAL_RECALL'].includes(kitchen.latestBatchPublicStatus)
      const color = !valid ? '#c81e1e' : hold ? '#b45309' : '#0e7c5b'
      const selected = kitchen._id === selectedKitchen._id
      const label = kitchen.kitchenCode.slice(-2).replace(/[^a-zA-Z0-9]/g, '')
      const icon = L.divIcon({ className: 'curvis-map-marker', iconSize: [44, 44], iconAnchor: [22, 22], html: `<span style="background:${color};${selected ? 'border-color:#0f2942;box-shadow:0 0 0 6px #0e7c5b33' : ''}">${label}</span>` })
      L.marker([kitchen.lat, kitchen.lng], { icon, title: `Pilih ${kitchen.name}, ${kitchen.district}`, keyboard: true }).on('click', () => onSelectKitchen(kitchen._id)).addTo(layer)
    }
    return () => { layer.remove() }
  }, [kitchens, selectedKitchen, onSelectKitchen, nowMs, ready])

  return <div className="relative"><div ref={container} className="curvis-leaflet-map h-[310px] w-full sm:h-[410px]" aria-label="Peta lokasi dapur dan sekolah penerima" /><a href="https://www.maptiler.com/" className="absolute bottom-2 left-2 z-[400]"><img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler" width="90" /></a></div>
}
