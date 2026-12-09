import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { UploadForm } from '@/components/UploadForm';
import { DOC_LABEL } from '@/modules/documents/pdf';
export default async function Docs() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const gen = await db.generatedDocument.findMany({ where: { patientId: p.id }, orderBy: { issuedAt: 'desc' } });
  const docs = await db.medicalDocument.findMany({ where: { patientId: p.id }, orderBy: { createdAt: 'desc' } });
  return (<><PageTitle title="Mis documentos" sub="Estudios, recetas e informes. Sólo vos y los profesionales que autorizaste pueden verlos." />
    <a href={`/api/hc/${p.id}`} className="btn-ghost mb-4">Descargar mi historia clínica (PDF)</a>
    <div className="card mb-4"><UploadForm /></div>
    {gen.length > 0 && <div className="mb-4 space-y-2">{gen.map((g) => <a key={g.id} href={`/api/generated/${g.id}`} target="_blank" className="card flex justify-between hover:border-brand-500"><b>{DOC_LABEL[g.type]}</b><span className="text-xs text-slate-500">{fmtDateTime(g.issuedAt)}</span></a>)}</div>}
    <div className="space-y-2">{docs.map((d) => <a key={d.id} href={`/api/documents/${d.id}`} target="_blank" className="card flex items-center justify-between hover:border-brand-500"><div><b>{d.title}</b><p className="text-xs text-slate-500">{d.category} · {fmtDateTime(d.createdAt)}</p></div><span className="text-sm text-brand-600">Abrir</span></a>)}
      {docs.length === 0 && <p className="text-sm text-slate-500">Sin documentos.</p>}</div></>);
}
