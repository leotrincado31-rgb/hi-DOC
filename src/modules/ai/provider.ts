/**
 * Capa de abstracción de IA de HI DOC! (Etapa 4).
 * ESTADO: interfaces y guardarraíles definidos. NINGÚN proveedor está conectado todavía.
 * Para activar: implementar un adaptador (p.ej. anthropic.ts) y registrarlo en `getLLM()`.
 */
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export interface LLMProvider {
  readonly id: string;
  complete(opts: { messages: ChatMessage[]; json?: boolean; maxTokens?: number }): Promise<{ text: string; tokensIn: number; tokensOut: number; model: string }>;
}
export interface STTProvider { readonly id: string; transcribe(audio: Buffer, mime: string, lang?: string): Promise<{ text: string; segments?: { speaker: number; text: string }[] }>; }
export interface OCRProvider { readonly id: string; extract(file: Buffer, mime: string): Promise<{ text: string }>; }

export class ProviderNotConfigured extends Error {
  constructor(public capability: string, public envVars: string[]) {
    super(`${capability} no está configurado. Definí: ${envVars.join(', ')}`);
  }
}
export function getLLM(): LLMProvider {
  // Ejemplo de registro futuro: if (process.env.ANTHROPIC_API_KEY) return new AnthropicProvider();
  throw new ProviderNotConfigured('Proveedor de IA (LLM)', ['AI_PROVIDER', 'ANTHROPIC_API_KEY | OPENAI_API_KEY']);
}
export function getSTT(): STTProvider {
  throw new ProviderNotConfigured('Transcripción de audio (STT)', ['DEEPGRAM_API_KEY | OPENAI_API_KEY']);
}
export const aiStatus = () => ({
  llm: !!(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY) && false, // sin adaptador implementado
  stt: false, ocr: false,
});

/** Reglas no negociables que todo prompt de sistema del copiloto debe incluir. */
export const CLINICAL_GUARDRAILS = `
Sos HI DOC! AI, asistente de apoyo a la decisión clínica de un MÉDICO. No sos médico ni reemplazás su criterio.
- NUNCA inventes datos del paciente, valores, estudios ni bibliografía. Si algo no fue mencionado, indicá "no referido".
- Distinguí siempre: referido por el paciente / documentado / hallazgo del profesional.
- Sólo citá fuentes que te fueron provistas por el módulo de recuperación (PubMed, guías). Si no hay fuente, decí "sin fuente verificada".
- No prescribas, no ordenes, no cierres diagnósticos: ofrecé sugerencias para revisión del médico.
- Señalá signos de alarma y criterios de derivación cuando correspondan.
- Indicá limitaciones de la evidencia y el nivel de incertidumbre.`;
