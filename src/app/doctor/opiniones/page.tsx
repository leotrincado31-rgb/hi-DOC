import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { replyReview, requestReviewRevision } from '@/modules/reviews/actions';
export default async function Op() {
  const { doctor } = await currentDoctor();
  const rs = await db.review.findMany({ where: { doctorId: doctor.id, status: 'PUBLISHED' }, include: { reply: true }, orderBy: { createdAt: 'desc' } });
  const avg = rs.length ? (rs.reduce((a, r) => a + r.qualityOfCare, 0) / rs.length).toFixed(1) : '—';
  return (<><PageTitle title="Opiniones" sub={`${rs.length} publicadas · calidad de atención ${avg}. Las opiniones son anónimas.`} />
    <div className="space-y-3">{rs.map((r) => <div key={r.id} className="card"><p className="text-sm">★ {r.qualityOfCare} · Espera {r.waitTime} · Trato {r.treatment}{r.extraCharged ? ` · Adicional ${r.extraWasInformed ? 'informado' : 'NO informado'}` : ''}</p>
      {r.comment && <p className="mt-2 text-sm">“{r.comment}”</p>}
      <form action={replyReview} className="mt-3 flex gap-2"><input type="hidden" name="id" value={r.id} /><input name="body" defaultValue={r.reply?.body ?? ''} placeholder="Responder públicamente…" className="input" maxLength={600} /><button className="btn-ghost">Responder</button></form>
      {r.doctorFlagged ? <p className="mt-2 text-xs text-amber-700">Revisión solicitada: un moderador la evaluará.</p> : <form action={requestReviewRevision} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="text-xs text-slate-500 underline">Solicitar revisión por contenido abusivo</button></form>}</div>)}
      {rs.length === 0 && <p className="text-sm text-slate-500">Aún no tenés opiniones.</p>}</div></>);
}
