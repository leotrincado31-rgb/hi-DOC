import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { audit } from '@/lib/audit';
import { renderPdf, DOC_LABEL } from '@/modules/documents/pdf';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession(); if (!s) return new NextResponse('No autorizado', { status: 401 });
  const g = await db.generatedDocument.findUnique({ where: { id: (await params).id }, include: { doctor: { include: { user: true, specialties: { include: { specialty: true }, take: 1 } } } } });
  if (!g) return new NextResponse('No encontrado', { status: 404 });
  const patient = await db.patient.findUnique({ where: { id: g.patientId }, include: { user: true } });
  const allowed = (s.role === 'DOCTOR' && g.doctor.userId === s.uid) || (s.role === 'PATIENT' && patient?.userId === s.uid);
  if (!allowed || !patient) return new NextResponse('Prohibido', { status: 403 });
  const b = JSON.parse(g.bodyJson) as { diagnosis?: string; text: string; days?: number; referTo?: string };
  const origin = new URL(req.url).origin;
  const sections: [string, string][] = [
    ['DIAGNÓSTICO', b.diagnosis ?? ''], ['DERIVAR A', b.referTo ?? ''], ['DÍAS DE REPOSO', b.days ? `${b.days} (${b.days === 1 ? 'un día' : b.days + ' días'})` : ''],
    [g.type === 'PRESCRIPTION' ? 'INDICACIONES' : 'DETALLE', b.text]];
  const bytes = await renderPdf({ title: DOC_LABEL[g.type], doctorName: `Dr/a. ${g.doctor.user.firstName} ${g.doctor.user.lastName}`, license: `${g.doctor.licenseNumber} (${g.doctor.licenseJurisdiction})`,
    specialty: g.doctor.specialties[0]?.specialty.name, patientName: `${patient.user.firstName} ${patient.user.lastName}`, patientDoc: patient.documentNumber, issuedAt: g.issuedAt, sections,
    verifyCode: g.verifyCode, verifyUrl: `${origin}/verificar/${g.verifyCode}`,
    footerNote: g.type === 'PRESCRIPTION' ? 'Constancia de indicación emitida en HI DOC!. NO reemplaza a la receta electrónica oficial (integración pendiente).' : undefined });
  await audit(s.uid, 'DOC_PDF_DOWNLOAD', 'GeneratedDocument', g.id);
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${g.type.toLowerCase()}-${g.verifyCode}.pdf"`, 'Cache-Control': 'private, no-store' } });
}
