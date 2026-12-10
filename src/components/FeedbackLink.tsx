'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
/** Botón flotante para enviar sugerencias/errores sin salir de la app. */
export function FeedbackLink() {
  const path = usePathname();
  if (path.startsWith('/sugerencias')) return null;
  return <Link href={`/sugerencias?desde=${encodeURIComponent(path)}`} className="fixed bottom-4 right-4 z-30 rounded-full bg-brand-900 px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-brand-800">Enviar sugerencia</Link>;
}
