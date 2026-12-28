import { db } from '@/lib/db';
import { decryptField } from '@/lib/crypto';
import { makeLLM, makeSTT, type LLMKind, type STTKind } from './adapters';
import { makeLLMAnalyzer } from './llm-analyzer';
import { ProviderNotConfigured, type LLMProvider, type STTProvider } from './provider';
import { RulesAnalyzer } from './rules';
import type { ClinicalAnalyzer } from './types';

/**
 * Resolución de motores POR PROFESIONAL:
 *  1) su propia cuenta (BYOK, clave cifrada)  →  2) clave de la plataforma (futuro plan administrado)  →  3) motor de reglas.
 * El consumo de una cuenta propia lo paga el profesional, por eso no se le aplica el tope de tokens del plan.
 */
/** LLM propio del profesional, o null si no conectó ninguno (se usan las reglas). */
export async function getLLMFor(doctorId: string): Promise<LLMProvider | null> {
  const c = await db.doctorAiConfig.findUnique({ where: { doctorId } });
  return c?.llmProvider && c.llmKeyEnc && c.llmModel && c.acceptedTermsAt ? makeLLM(c.llmProvider as LLMKind, decryptField(c.llmKeyEnc), c.llmModel) : null;
}

export async function getAnalyzerFor(doctorId: string): Promise<{ analyzer: ClinicalAnalyzer; byok: boolean }> {
  const llm = await getLLMFor(doctorId);
  if (llm) return { analyzer: makeLLMAnalyzer(llm), byok: true };
  return { analyzer: RulesAnalyzer, byok: false };
}

export async function getSTTFor(doctorId: string): Promise<STTProvider> {
  const c = await db.doctorAiConfig.findUnique({ where: { doctorId } });
  if (c?.acceptedTermsAt && c.sttProvider) {
    const key = c.sttKeyEnc ? decryptField(c.sttKeyEnc) : c.sttProvider === 'openai' && c.llmProvider === 'openai' && c.llmKeyEnc ? decryptField(c.llmKeyEnc) : null;
    if (key) return makeSTT(c.sttProvider as STTKind, key);
  }
  if (process.env.DEEPGRAM_API_KEY) return makeSTT('deepgram', process.env.DEEPGRAM_API_KEY); // plan administrado por la plataforma
  throw new ProviderNotConfigured('Transcripción de audio (STT)', ['Configurá tu proveedor en “IA y audio”']);
}
