import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { hasSummaryConsent } from '@/modules/ai/summary-data';
import { revokeAccess, grantAccess, revokeAiSummary } from '@/modules/clinical/actions';
export default async function Priv() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const grants = await db.patientAccessGrant.findMany({ where: { patientId: p.id }, include: { doctor: { include: { user: true } } } });
  const ai = new Set((await Promise.all(grants.map(async (g) => ((await hasSummaryConsent(s.uid, g.doctor.userId)) ? g.doctorId : null)))).filter(Boolean));
  const log = await db.auditLog.findMany({ where: { OR: [{ entity: 'MedicalDocument', userId: { not: s.uid }, action: 'DOC_DOWNLOAD' }] }, take: 0 });
  void log;
  return (<><PageTitle title="Privacidad y accesos" sub="Controlá qué profesionales pueden ver tu historia clínica (Ley 26.529 y Ley 25.326)." />
    <div className="space-y-2">{grants.map((g) => <div key={g.doctorId} className="card flex flex-wrap items-center justify-between gap-2"><div><b>Dr/a. {g.doctor.user.firstName} {g.doctor.user.lastName}</b>
      <p className="text-xs text-slate-500">{g.revokedAt ? `Acceso revocado el ${fmtDateTime(g.revokedAt)}` : `Acceso concedido el ${fmtDateTime(g.grantedAt)}`}</p></div>
      {ai.has(g.doctorId) && <form action={revokeAiSummary} className="flex items-center gap-2 text-xs text-slate-600"><input type="hidden" name="doctorUserId" value={g.doctor.userId} />Autorizaste resumir tu historia con IA<button className="font-semibold text-red-600 underline">Retirar permiso</button></form>}
      <form action={g.revokedAt ? grantAccess : revokeAccess}><input type="hidden" name="doctorId" value={g.doctorId} /><button className={g.revokedAt ? 'btn-ghost' : 'btn-ghost text-red-600'}>{g.revokedAt ? 'Volver a permitir' : 'Revocar acceso'}</button></form></div>)}
      {grants.length === 0 && <p className="text-sm text-slate-500">Ningún profesional tiene acceso a tu historia clínica.</p>}</div></>);
}
