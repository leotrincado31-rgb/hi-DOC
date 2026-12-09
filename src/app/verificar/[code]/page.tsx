import { db } from '@/lib/db';
import { Logo } from '@/components/Logo';
import { DOC_LABEL } from '@/modules/documents/pdf';
export const metadata = { title: 'Validar documento' };
export const dynamic = 'force-dynamic';
export default async function Verificar({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const g = await db.generatedDocument.findUnique({ where: { verifyCode: code.toUpperCase() }, include: { doctor: { include: { user: true } } } });
  const pat = g ? await db.patient.findUnique({ where: { id: g.patientId }, include: { user: true } }) : null;
  const initials = pat ? `${pat.user.firstName[0]}. ${pat.user.lastName[0]}.` : '';
  return (<main className="mx-auto max-w-md p-4"><div className="py-4"><Logo /></div>
    <div className="card">{g ? (<><p className="badge bg-emerald-50 text-emerald-700">✓ Documento auténtico</p>
      <h1 className="mt-3 text-xl font-bold text-brand-900">{DOC_LABEL[g.type]}</h1>
      <dl className="mt-3 space-y-2 text-sm"><div><dt className="label">Emitido por</dt><dd>Dr/a. {g.doctor.user.firstName} {g.doctor.user.lastName} · Mat. {g.doctor.licenseNumber} ({g.doctor.licenseJurisdiction})</dd></div>
        <div><dt className="label">Paciente</dt><dd>{initials}</dd></div><div><dt className="label">Fecha</dt><dd>{g.issuedAt.toLocaleDateString('es-AR')}</dd></div></dl>
      <p className="mt-3 text-xs text-slate-500">Por privacidad no se muestra el contenido clínico. Esta validación confirma que HI DOC! emitió el documento; no equivale a firma digital certificada.</p></>)
      : <><p className="badge bg-red-50 text-red-700">Código no encontrado</p><p className="mt-3 text-sm">No existe un documento con ese código. Verificá que esté bien escrito.</p></>}</div></main>);
}
