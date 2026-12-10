import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { markFeedbackRead } from '@/modules/ops/feedback-actions';
export const metadata = { title: 'Sugerencias' };
export default async function Sug() {
  await requireRole('ADMIN', 'SUPPORT');
  const rows = await db.feedback.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 200 });
  return (<><PageTitle title="Sugerencias del piloto" sub={`${rows.filter((r) => r.status === 'NEW').length} sin leer`} />
    <div className="space-y-2">{rows.length === 0 && <p className="card text-sm text-slate-500">Todavía no hay mensajes.</p>}
      {rows.map((r) => <div key={r.id} className={`card text-sm ${r.status === 'NEW' ? 'border-brand-500' : 'opacity-70'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><span><span className="badge bg-brand-50 text-brand-700">{r.kind}</span> <span className="text-xs text-slate-500">{r.role} · {r.page || '—'} · {fmtDateTime(r.createdAt)}</span></span>
          {r.status === 'NEW' && <form action={markFeedbackRead}><input type="hidden" name="id" value={r.id} /><button className="text-xs font-semibold text-brand-600">Marcar leída</button></form>}</div>
        <p className="mt-2 whitespace-pre-wrap">{r.message}</p></div>)}</div></>);
}
