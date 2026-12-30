'use client';
import { markWhatsapp } from '@/modules/agenda/actions';
export function WhatsappButton({ id, href, again }: { id: string; href: string; again: boolean }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => { void markWhatsapp(id); }} className={again ? 'btn-ghost' : 'btn-accent'}>{again ? 'Abrir de nuevo' : 'Recordar por WhatsApp'}</a>;
}
