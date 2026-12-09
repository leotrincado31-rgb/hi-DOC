import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { UploadForm } from '@/components/UploadForm';
export default async function Docs() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const docs = await db.medicalDocument.findMany({ where: { patientId: p.id }, orderBy: { createdAt: 'desc' } });
  return (<><PageTitle title="Mis documentos" sub="Estudios, recetas e informes. Sólo vos y los profesionales que autorizaste pueden verlos." />
    <div className="card mb-4"><UploadForm /></div>
    <div className="space-y-2">{docs.map((d) => <a key={d.id} href={`/api/documents/${d.id}`} target="_blank" className="card flex items-center justify-between hover:border-brand-500"><div><b>{d.title}</b><p className="text-xs text-slate-500">{d.category} · {fmtDateTime(d.createdAt)}</p></div><span className="text-sm text-brand-600">Abrir</span></a>)}
      {docs.length === 0 && <p className="text-sm text-slate-500">Sin documentos.</p>}</div></>);
}
