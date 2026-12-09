import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { moderateReview } from '@/modules/admin/actions';
export default async function Op() {
  await requireRole('ADMIN', 'SUPPORT');
  const rs = await db.review.findMany({ where: { OR: [{ status: { in: ['PENDING', 'FLAGGED'] } }, { doctorFlagged: true, status: 'PUBLISHED' }] }, include: { doctor: { include: { user: true } } }, orderBy: { createdAt: 'asc' } });
  return (<><PageTitle title="Moderación de opiniones" sub="La identidad del paciente nunca se muestra." />
    <div className="space-y-3">{rs.map((r) => <div key={r.id} className="card"><p className="text-xs text-slate-500">{r.doctorFlagged && '⚑ El profesional pidió revisión · '}Sobre Dr/a. {r.doctor.user.lastName}</p><p className="my-2 text-sm">{r.comment ?? '(sin comentario)'}</p>
      <form action={moderateReview} className="flex gap-2"><input type="hidden" name="id" value={r.id} /><button name="status" value="PUBLISHED" className="btn-primary">Publicar</button><button name="status" value="REJECTED" className="btn-ghost text-red-600">Rechazar</button></form></div>)}
      {rs.length === 0 && <p className="text-sm text-slate-500">Nada para moderar.</p>}</div></>);
}
