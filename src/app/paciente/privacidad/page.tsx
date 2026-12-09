import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { revokeAccess, grantAccess } from '@/modules/clinical/actions';
export default async function Priv() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const grants = await db.patientAccessGrant.findMany({ where: { patientId: p.id }, include: { doctor: { include: { user: true } } } });
  const log = await db.auditLog.findMany({ where: { OR: [{ entity: 'MedicalDocument', userId: { not: s.uid }, action: 'DOC_DOWNLOAD' }] }, take: 0 });
  void log;
  return (<><PageTitle title="Privacidad y accesos" sub="Controlá qué profesionales pueden ver tu historia clínica (Ley 26.529 y Ley 25.326)." />
    <div className="space-y-2">{grants.map((g) => <div key={g.doctorId} className="card flex items-center justify-between"><div><b>Dr/a. {g.doctor.user.firstName} {g.doctor.user.lastName}</b>
      <p className="text-xs text-slate-500">{g.revokedAt ? `Acceso revocado el ${fmtDateTime(g.revokedAt)}` : `Acceso concedido el ${fmtDateTime(g.grantedAt)}`}</p></div>
      <form action={g.revokedAt ? grantAccess : revokeAccess}><input type="hidden" name="doctorId" value={g.doctorId} /><button className={g.revokedAt ? 'btn-ghost' : 'btn-ghost text-red-600'}>{g.revokedAt ? 'Volver a permitir' : 'Revocar acceso'}</button></form></div>)}
      {grants.length === 0 && <p className="text-sm text-slate-500">Ningún profesional tiene acceso a tu historia clínica.</p>}</div></>);
}
