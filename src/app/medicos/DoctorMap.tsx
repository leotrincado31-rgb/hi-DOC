'use client';
import { useEffect, useRef } from 'react';
import type { Map as LMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';

export function DoctorMap({ pins }: { pins: { slug: string; name: string; lat: number; lng: number }[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    let map: LMap | undefined; let cancelled = false;
    // Leaflet toca `window` al importarse: se carga sólo en el navegador (si no, falla el render del servidor)
    import('leaflet').then(({ default: L }) => {
    if (cancelled || !el.current) return;
    map = L.map(el.current).setView([-34.6, -58.42], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(map);
    const icon = L.divIcon({ className: '', html: '<div style="width:18px;height:18px;border-radius:50%;background:#14C8B4;border:3px solid #0B2A5B"></div>', iconSize: [18, 18] });
    const group = L.featureGroup(pins.map((p) => {
      const m = L.marker([p.lat, p.lng], { icon });
      const a = document.createElement('a'); a.href = `/medicos/${p.slug}`; a.textContent = p.name; m.bindPopup(a); return m;
    })).addTo(map);
    if (pins.length) map.fitBounds(group.getBounds().pad(0.3), { maxZoom: 13 });
    });
    return () => { cancelled = true; map?.remove(); };
  }, [pins]);
  return <div ref={el} className="h-full w-full" role="application" aria-label="Mapa de profesionales" />;
}
