import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { storage } from '@/lib/storage';
import { audit } from '@/lib/audit';
// Credenciales profesionales (no clínicas): visibles para el propio médico y administradores.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession(); if (!s) return new NextResponse('No autorizado', { status: 401 });
  const c = await db.doctorCredential.findUnique({ where: { id: (await params).id }, include: { doctor: true } });
  if (!c || !(s.role === 'ADMIN' || (s.role === 'DOCTOR' && c.doctor.userId === s.uid))) return new NextResponse('Prohibido', { status: 403 });
  await audit(s.uid, 'CREDENTIAL_VIEW', 'DoctorCredential', c.id);
  return new NextResponse(new Uint8Array(await storage.get(c.storageKey)), { headers: { 'Content-Type': c.mimeType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
