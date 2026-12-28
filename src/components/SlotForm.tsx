import { Form } from '@/components/ui';
import { fmtTime } from '@/components/Shell';
import { getAvailableSlots, dayKey, type Slot } from '@/modules/agenda/slots';
import { AGENDA_DAYS } from '@/modules/agenda/service';

type Action = React.ComponentProps<typeof Form>['action'];

/** Horarios libres de un profesional agrupados por día; `day` sin turnos libres cae en el primero disponible. */
export async function freeDays(doctorId: string, day?: string, opts: { horizon?: number; type?: Slot['type'] } = {}) {
  const all = (await getAvailableSlots(doctorId, opts.horizon ?? AGENDA_DAYS)).filter((s) => !opts.type || s.type === opts.type);
  const days = [...new Set(all.map((s) => dayKey(s.startsAt)))];
  const chosen = day && days.includes(day) ? day : days.find((d) => !day || d >= day) ?? days[0];
  return { days, chosen, slots: all.filter((s) => dayKey(s.startsAt) === chosen) };
}

export function SlotForm({ action, slots, hidden, submit, children }: { action: Action; slots: Slot[]; hidden: Record<string, string>; submit: string; children?: React.ReactNode }) {
  return (<Form action={action} submit={submit}>
    {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    <fieldset><legend className="label">Horario</legend><div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{slots.map((s) => <label key={s.startsAt.toISOString()} className="cursor-pointer rounded-lg border border-slate-200 px-2 py-2 text-center text-sm has-[:checked]:border-teal-600 has-[:checked]:bg-teal-500/10">
      <input type="radio" name="startsAt" value={s.startsAt.toISOString()} className="sr-only" required /><b>{fmtTime(s.startsAt)}</b><span className="block text-xs text-slate-500">{s.type === 'VIRTUAL' ? 'Video' : 'Presencial'}</span></label>)}</div></fieldset>
    {children}
  </Form>);
}

export const dayLabel = (key: string) => new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`));
