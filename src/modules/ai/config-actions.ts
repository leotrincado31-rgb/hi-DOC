'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { encryptField, decryptField } from '@/lib/crypto';
import { rateLimit } from '@/lib/rate-limit';
import { currentDoctor } from '@/modules/clinical/access';
import { limitsFor } from '@/modules/billing/limits';
import { verifyLLM, verifySTT, type LLMKind, type STTKind } from './adapters';
import type { ActionState } from '@/modules/agenda/actions';

const schema = z.object({
  llmProvider: z.enum(['', 'anthropic', 'openai', 'gemini']).default(''), llmModel: z.string().trim().max(80).default(''), llmKey: z.string().trim().max(400).default(''),
  sttProvider: z.enum(['', 'deepgram', 'openai']).default(''), sttKey: z.string().trim().max(400).default(''),
  accept: z.literal('on', { message: 'Debés aceptar las condiciones de uso de tu propia cuenta de IA' }),
});
const last4 = (k: string) => k.slice(-4);

export async function saveAiConfig(_: ActionState, fd: FormData): Promise<ActionState> {
  const { session, doctor } = await currentDoctor();
  if (!(await limitsFor(doctor.id)).aiEnabled) return { error: 'HI DOC! AI requiere el plan Premium.' };
  if (!rateLimit(`aicfg:${session.uid}`, 10, 10 * 60_000)) return { error: 'Demasiados intentos. Probá en unos minutos.' };
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const cur = await db.doctorAiConfig.findUnique({ where: { doctorId: doctor.id } });
  const data: Record<string, unknown> = { acceptedTermsAt: cur?.acceptedTermsAt ?? new Date(), verifiedAt: new Date() };
  try {
    if (d.llmProvider) {
      if (!d.llmModel) return { error: 'Indicá el nombre del modelo (lo ves en la consola de tu proveedor).' };
      let key = d.llmKey;
      if (!key) { if (cur?.llmKeyEnc && cur.llmProvider === d.llmProvider) key = decryptField(cur.llmKeyEnc); else return { error: 'Pegá tu clave de API del proveedor de IA.' }; }
      await verifyLLM(d.llmProvider as LLMKind, key, d.llmModel); // llamada real: valida clave, saldo y modelo
      Object.assign(data, { llmProvider: d.llmProvider, llmModel: d.llmModel, llmKeyEnc: encryptField(key), llmKeyLast4: last4(key) });
    }
    if (d.sttProvider) {
      let key = d.sttKey;
      if (!key) {
        if (cur?.sttKeyEnc && cur.sttProvider === d.sttProvider) key = decryptField(cur.sttKeyEnc);
        else if (d.sttProvider === 'openai' && d.llmProvider === 'openai') key = d.llmKey || (cur?.llmKeyEnc ? decryptField(cur.llmKeyEnc) : '');
        if (!key) return { error: 'Pegá tu clave de API del servicio de audio.' };
      }
      await verifySTT(d.sttProvider as STTKind, key);
      const reuse = !d.sttKey && d.sttProvider === 'openai' && d.llmProvider === 'openai';
      Object.assign(data, { sttProvider: d.sttProvider, sttKeyEnc: reuse ? null : encryptField(key), sttKeyLast4: last4(key) });
    }
  } catch (e) { return { error: e instanceof Error ? e.message : 'No se pudo validar la clave' }; }
  if (!d.llmProvider && !d.sttProvider) return { error: 'Elegí al menos un proveedor de IA o de audio.' };
  await db.doctorAiConfig.upsert({ where: { doctorId: doctor.id }, create: { doctorId: doctor.id, ...data }, update: data });
  await audit(session.uid, 'AI_CONFIG_SAVE', 'Doctor', doctor.id, { llm: d.llmProvider || null, stt: d.sttProvider || null }); // nunca se registran claves
  revalidatePath('/doctor/ia');
  return { ok: 'Configuración verificada y guardada. Tu clave quedó cifrada.' };
}

export async function removeAiConfig(fd: FormData) {
  const { session, doctor } = await currentDoctor();
  const what = String(fd.get('what'));
  const data = what === 'stt' ? { sttProvider: null, sttKeyEnc: null, sttKeyLast4: null } : what === 'llm' ? { llmProvider: null, llmModel: null, llmKeyEnc: null, llmKeyLast4: null } : null;
  if (!data) return;
  await db.doctorAiConfig.updateMany({ where: { doctorId: doctor.id }, data });
  await audit(session.uid, 'AI_CONFIG_REMOVE_' + what.toUpperCase(), 'Doctor', doctor.id);
  revalidatePath('/doctor/ia');
}
