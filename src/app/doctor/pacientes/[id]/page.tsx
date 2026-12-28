import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { currentDoctor, canAccessPatient } from '@/modules/clinical/access';
import { decryptField } from '@/lib/crypto';
import { audit } from '@/lib/audit';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { startEncounter } from '@/modules/clinical/actions';
import { UploadForm } from '@/components/UploadForm';
import { DocGenerator } from '@/components/DocGenerator';
import { SummaryPanel } from '@/components/ai/SummaryPanel';
import { limitsFor } from '@/modules/billing/limits';
import { getLLMFor } from '@/modules/ai/registry';
import { hasSummaryConsent } from '@/modules/ai/summary-data';
import { DOC_LABEL } from '@/modules/documents/pdf';
import { dxText } from '@/modules/clinical/diagnoses';
import { formatVitals } from '@/modules/clinical/vitals';

export default async function HC({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dx?: string; firmada?: string; turno?: string }> }) {
  const { session, doctor } = await currentDoctor(); const { id } = await params; const { dx, firmada, turno } = await searchParams;
  if (!(await canAccessPatient(doctor.id, id))) notFound();
  const p = await db.patient.findUnique({ where: { id }, include: { user: true, allergies: true, medications: { where: { active: true } } } });
  if (!p) notFound();
  const gen = await db.generatedDocument.findMany({ where: { patientId: id, doctorId: doctor.id }, orderBy: { issuedAt: 'desc' } });
  const [encs, docs] = await Promise.all([
    db.encounter.findMany({ where: { patientId: id, ...(dx ? { diagnoses: { some: { label: { contains: dx, mode: 'insensitive' } } } } : {}) }, orderBy: { startedAt: 'desc' }, include: { diagnoses: true, doctor: { include: { user: true } } } }),
    db.medicalDocument.findMany({ where: { patientId: id }, orderBy: { createdAt: 'desc' } }),
  ]);
  const [lim, llm, consented] = await Promise.all([limitsFor(doctor.id), getLLMFor(doctor.id), hasSummaryConsent(p.userId, session.uid)]);
  await audit(session.uid, 'HC_READ', 'Patient', id);
  // Un médico ve sus propias consultas completas; las de otros colegas sólo como resumen (autorización por profesional)
  const age = p.birthDate ? Math.floor((Date.now() - p.birthDate.getTime()) / 31_557_600_000) : null;
  return (<><PageTitle title={`${p.user.lastName}, ${p.user.firstName}`} sub={[age != null && `${age} años`, p.sex, p.insuranceName].filter(Boolean).join(' · ') || 'Historia clínica'} />
    {firmada && <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl2 border border-teal-500/40 bg-teal-500/10 p-4 text-sm">
      <b className="mr-auto">Consulta firmada.</b>{turno && <Link href={`/doctor/agenda/turno/${encodeURIComponent(turno)}#cobro`} className="btn-accent">Cobrar</Link>}<Link href={`/doctor/agenda/nuevo?paciente=${id}`} className="btn-primary">Dar próximo turno</Link><a href="#documentos" className="btn-ghost">Emitir certificado o indicación</a><Link href="/doctor/agenda" className="btn-ghost">Volver a la agenda</Link></div>}
    <div className="mb-4 flex flex-wrap gap-2"><form action={startEncounter}><input type="hidden" name="patientId" value={id} /><button className="btn-primary">+ Nueva consulta</button></form><Link href={`/doctor/agenda/nuevo?paciente=${id}`} className="btn-ghost">Dar turno</Link>{p.createdByDoctorId === doctor.id && <Link href={`/doctor/pacientes/${id}/datos`} className="btn-ghost">Editar datos</Link>}<a href={`/api/hc/${id}`} className="btn-ghost">Exportar HC (PDF)</a>
      <form className="flex gap-2"><input name="dx" defaultValue={dx} placeholder="Filtrar por diagnóstico" className="input" /><button className="btn-ghost">Filtrar</button></form></div>
    <SummaryPanel patientId={id} enabled={lim.aiEnabled} engine={llm ? 'llm' : 'rules'} consented={consented} />
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card"><h2 className="font-bold text-brand-900">Alergias</h2><p className="mt-1 text-sm">{p.allergies.map((a) => a.substance).join(', ') || 'Sin alergias registradas'}</p></section>
      <section className="card"><h2 className="font-bold text-brand-900">Medicación habitual</h2><p className="mt-1 text-sm">{p.medications.map((m) => `${m.name} ${m.dose ?? ''}`).join(', ') || 'Sin medicación registrada'}</p></section></div>
    <h2 className="mb-2 mt-6 font-bold text-brand-900">Consultas</h2>
    <div className="space-y-3">{encs.map((e) => { const mine = e.doctorId === doctor.id; return (
      <article key={e.id} className="card"><div className="flex justify-between text-sm"><b>{fmtDateTime(e.startedAt)} · Dr/a. {e.doctor.user.lastName}</b><span className="badge bg-slate-100 text-slate-600">{e.status === 'SIGNED' ? 'Firmada' : 'Borrador'}</span></div>
        <p className="mt-1 text-xs text-slate-500">Diagnósticos: {e.diagnoses.map(dxText).join('; ') || '—'}</p>
        {mine && e.vitalsEnc && <p className="mt-2 text-sm"><span className="label">Signos vitales</span>{formatVitals(JSON.parse(decryptField(e.vitalsEnc)))}</p>}
        {mine ? <dl className="mt-3 space-y-2 text-sm">{([['Motivo', e.reasonEnc], ['Enfermedad actual', e.presentIllnessEnc], ['Antecedentes', e.historyEnc], ['Examen físico', e.examEnc], ['Impresión diagnóstica', e.impressionEnc], ['Plan / tratamiento', e.planEnc]] as const).map(([l, v]) => v && <div key={l}><dt className="label">{l}</dt><dd className="whitespace-pre-wrap">{decryptField(v)}</dd></div>)}</dl>
          : <p className="mt-2 text-xs italic text-slate-500">Consulta de otro profesional: contenido reservado a quien la realizó.</p>}</article>); })}
      {encs.length === 0 && <p className="text-sm text-slate-500">Sin consultas registradas.</p>}</div>
    <h2 id="documentos" className="mb-2 mt-6 font-bold text-brand-900">Certificados, recetas y derivaciones</h2>
    <div className="card mb-3"><DocGenerator patientId={id} /></div>
    <div className="mb-2 space-y-2">{gen.map((g) => <a key={g.id} href={`/api/generated/${g.id}`} target="_blank" className="card flex justify-between hover:border-brand-500"><b>{DOC_LABEL[g.type]}</b><span className="text-xs text-slate-500">{fmtDateTime(g.issuedAt)} · {g.verifyCode}</span></a>)}</div>
    <h2 className="mb-2 mt-6 font-bold text-brand-900">Estudios y documentos</h2>
    <div className="card mb-3"><UploadForm patientId={id} /></div>
    <div className="space-y-2">{docs.map((d) => <a key={d.id} href={`/api/documents/${d.id}`} target="_blank" className="card flex justify-between hover:border-brand-500"><span><b>{d.title}</b> <span className="text-xs text-slate-500">{d.category}</span></span><span className="text-xs text-slate-500">{fmtDateTime(d.createdAt)}</span></a>)}</div></>);
}
