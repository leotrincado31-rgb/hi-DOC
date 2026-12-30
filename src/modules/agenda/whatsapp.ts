/** Número para wa.me. En Argentina los celulares van como 549 + código de área + número, sin 0 ni 15. Null si está incompleto. */
export function waNumber(phone: string | null | undefined): string | null {
  const raw = (phone ?? '').trim(); if (!raw) return null;
  let d = raw.replace(/\D/g, '').replace(/^00/, '');
  const intl = raw.startsWith('+') || raw.startsWith('00');
  if (intl && !d.startsWith('54')) return d.length >= 8 && d.length <= 15 ? d : null;
  if (d.startsWith('54') && d.length >= 12) { d = d.slice(2); if (d.startsWith('9') && d.length >= 11) d = d.slice(1); }
  d = d.replace(/^0/, '');
  if (d.length === 12) for (const area of d.startsWith('11') ? [2] : [3, 4]) if (d.slice(area, area + 2) === '15') { d = d.slice(0, area) + d.slice(area + 2); break; }
  return d.length === 10 ? `549${d}` : null;
}

const when = (d: Date) => new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
/** Sólo datos del turno: nunca el motivo ni nada clínico. */
export function reminderText(a: { firstName: string; doctorName: string; startsAt: Date; virtual: boolean; address?: string | null }) {
  return `Hola ${a.firstName}, te recordamos tu turno con ${a.doctorName}: ${when(a.startsAt)} h${a.virtual ? ' (videoconsulta)' : a.address ? `, en ${a.address}` : ''}. ¿Nos confirmás? Si no podés, avisanos por acá y lo cambiamos.`;
}
export const waLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
