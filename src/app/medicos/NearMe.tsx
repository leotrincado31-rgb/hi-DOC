'use client';
import { useRouter, useSearchParams } from 'next/navigation';
// Geolocalización sólo con permiso explícito del navegador; las coordenadas viajan en la URL y no se guardan.
export function NearMe({ lat, km }: { lat?: string; lng?: string; km?: string }) {
  const r = useRouter(); const sp = useSearchParams();
  return (
    <button type="button" className="btn-ghost" onClick={() => {
      if (lat) { const q = new URLSearchParams(sp); ['lat', 'lng', 'km'].forEach((k) => q.delete(k)); r.push(`/medicos?${q}`); return; }
      navigator.geolocation.getCurrentPosition((p) => {
        const q = new URLSearchParams(sp); q.set('lat', String(p.coords.latitude)); q.set('lng', String(p.coords.longitude)); q.set('km', km || '15'); r.push(`/medicos?${q}`);
      }, () => alert('No pudimos obtener tu ubicación. Revisá los permisos del navegador.'));
    }}>{lat ? 'Quitar cercanía' : '📍 Cerca mío'}</button>
  );
}
