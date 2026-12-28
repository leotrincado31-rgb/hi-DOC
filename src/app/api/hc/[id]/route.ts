import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { audit } from '@/lib/audit';
import { decryptField } from '@/lib/crypto';
import { canAccessPatient } from '@/modules/clinical/access';
import { renderPdf } from '@/modules/documents/pdf';
import { dxText } from '@/modules/clinical/diagnoses';
import { formatVitals } from '@/modules/clinical/vitals';

/** Exporta la HC a PDF. Paciente: todas sus consultas firmadas. Médico: sólo las propias (con autorización vigente). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession(); if (!s) return new NextResponse('No autorizado', { status: 401 });
  const patient = await db.patient.findUnique({ where: { id: (await params).id }, include: { user: true, allergies: true, medications: true } });
  if (!patient) return new NextResponse('No encontrado', { status: 404 });
  let doctorFilter: string | undefined; let doctorName = 'Resumen para el paciente'; let license = '—';
  if (s.role === 'PATIENT') { if (patient.userId !== s.uid) return new NextResponse('Prohibido', { status: 403 }); }
  else if (s.role === 'DOCTOR') {
    const d = await db.doctor.findUnique({ where: { userId: s.uid }, include: { user: true } });
    if (!d || !(await canAccessPatient(d.id, patient.id))) return new NextResponse('Prohibido', { status: 403 });
    doctorFilter = d.id; doctorName = `Dr/a. ${d.user.firstName} ${d.user.lastName}`; license = d.licenseNumber;
  } else return new NextResponse('Prohibido', { status: 403 });
  const encs = await db.encounter.findMany({ where: { patientId: patient.id, status: 'SIGNED', ...(doctorFilter ? { doctorId: doctorFilter } : {}) }, orderBy: { startedAt: 'desc' }, include: { diagnoses: true, doctor: { include: { user: true } } } });
  const fmt = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
  const sections: [string, string][] = [['ALERGIAS', patient.allergies.map((a) => a.substance).join(', ') || 'Sin alergias registradas'], ['MEDICACIÓN HABITUAL', patient.medications.filter((m) => m.active).map((m) => `${m.name} ${m.dose ?? ''}`).join(', ') || 'Sin medicación registrada']];
  for (const e of encs) {
    const body = [['Motivo', e.reasonEnc], ['Enfermedad actual', e.presentIllnessEnc], ['Antecedentes', e.historyEnc], ['Examen físico', e.examEnc], ['Impresión', e.impressionEnc], ['Plan', e.planEnc]]
      .map(([l, v]) => v ? `${l}: ${decryptField(v)}` : '').concat(e.vitalsEnc ? `Signos vitales: ${formatVitals(JSON.parse(decryptField(e.vitalsEnc)))}` : '').filter(Boolean).join('\n');
    sections.push([`CONSULTA ${fmt(e.startedAt)} — Dr/a. ${e.doctor.user.lastName}${e.diagnoses.length ? ' — Dx: ' + e.diagnoses.map(dxText).join('; ') : ''}`, body]);
  }
  const bytes = await renderPdf({ title: 'Historia clínica', doctorName, license, patientName: `${patient.user.firstName} ${patient.user.lastName}`, patientDoc: patient.documentNumber, issuedAt: new Date(), sections,
    footerNote: 'Exportación de historia clínica. Documento confidencial (Ley 26.529). Envío seguro por email: no disponible aún.' });
  await audit(s.uid, 'HC_EXPORT_PDF', 'Patient', patient.id);
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="historia-clinica.pdf"', 'Cache-Control': 'private, no-store' } });
}
