import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { rateLimit } from '@/lib/rate-limit';
import { storage, checkFile } from '@/lib/storage';
import { callContext, isErr } from '@/modules/telemed/access';

// Compartir documento/imagen durante la consulta: se guarda en los documentos del paciente y se avisa por chat.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (!c.appt.callStartedAt || c.appt.callEndedAt) return new NextResponse('No disponible', { status: 409 });
  if (!rateLimit(`file:${c.uid}`, 10, 60_000)) return new NextResponse('Demasiados archivos', { status: 429 });
  const f = (await req.formData()).get('file');
  if (!(f instanceof File) || !f.size) return new NextResponse('Archivo requerido', { status: 400 });
  const buf = Buffer.from(await f.arrayBuffer());
  const chk = checkFile(buf, f.type); if ('error' in chk) return new NextResponse(chk.error, { status: 400 });
  const key = await storage.put(buf, chk.ext);
  const title = f.name.slice(0, 100) || 'Archivo compartido';
  const d = await db.medicalDocument.create({ data: { patientId: c.appt.patientId, uploadedBy: c.uid, category: f.type.startsWith('image/') ? 'PHOTO' : 'OTHER', title, storageKey: key, mimeType: f.type, sizeBytes: f.size, ocrStatus: 'UNAVAILABLE', encounterId: null } });
  await db.chatMessage.create({ data: { appointmentId: id, senderRole: c.role, body: `📎 [[doc:${d.id}]] ${title}` } });
  await audit(c.uid, 'CALL_FILE_SHARE', 'MedicalDocument', d.id);
  return NextResponse.json({ ok: true });
}
