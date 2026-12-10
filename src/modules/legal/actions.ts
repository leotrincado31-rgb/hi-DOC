'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { getSession } from '@/lib/session';
import { LEGAL_VERSION } from './documents';
import { consentsFrom, recordConsents } from './consents';

type S = { error?: string } | undefined;
export async function acceptCurrentTerms(_: S, fd: FormData): Promise<S> {
  const s = await getSession(); if (!s) redirect('/login');
  const c = consentsFrom(s.role === 'PATIENT' ? 'PATIENT' : 'DOCTOR', fd); if ('error' in c) return c;
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  await recordConsents(s.uid, c, ip); await audit(s.uid, 'LEGAL_ACCEPT', 'User', s.uid, { version: LEGAL_VERSION });
  redirect(s.role === 'PATIENT' ? '/paciente' : '/doctor');
}
