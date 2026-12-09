import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { storage } from '@/lib/storage';
import { audit } from '@/lib/audit';
import { canAccessPatient } from '@/modules/clinical/access';

// Descarga con control de acceso: el dueño (paciente) o un médico con autorización vigente.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new NextResponse('No autorizado', { status: 401 });
  const { id } = await params;
  const doc = await db.medicalDocument.findUnique({ where: { id }, include: { patient: true } });
  if (!doc) return new NextResponse('No encontrado', { status: 404 });
  let allowed = false;
  if (s.role === 'PATIENT') allowed = doc.patient.userId === s.uid;
  else if (s.role === 'DOCTOR') {
    const d = await db.doctor.findUnique({ where: { userId: s.uid } });
    allowed = !!d && (await canAccessPatient(d.id, doc.patientId));
  }
  if (!allowed) return new NextResponse('Prohibido', { status: 403 });
  await audit(s.uid, 'DOC_DOWNLOAD', 'MedicalDocument', id);
  const data = await storage.get(doc.storageKey);
  const safe = doc.title.replace(/[^\w.\- ]+/g, '_').slice(0, 80);
  return new NextResponse(new Uint8Array(data), { headers: {
    'Content-Type': doc.mimeType, 'Content-Disposition': `inline; filename="${safe}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
