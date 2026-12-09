import type { ChatMessage, LLMProvider, STTProvider } from './provider';

/**
 * Adaptadores de proveedores. El profesional usa SU PROPIA cuenta/clave (BYOK).
 * Las URLs base pueden redefinirse por entorno (gateways/proxy corporativo o pruebas): *_BASE_URL.
 * IMPORTANTE: una suscripción de consumo (ChatGPT Plus, Claude Pro, Gemini Advanced) NO incluye acceso por API; hace falta una clave de API de la consola del proveedor.
 */
export type LLMKind = 'anthropic' | 'openai' | 'gemini';
export type STTKind = 'deepgram' | 'openai';

export const LLM_INFO: Record<LLMKind, { label: string; defaultModel: string; console: string; keyHint: string }> = {
  anthropic: { label: 'Anthropic (Claude)', defaultModel: 'claude-sonnet-5-5', console: 'console.anthropic.com', keyHint: 'sk-ant-…' },
  openai: { label: 'OpenAI (GPT)', defaultModel: '', console: 'platform.openai.com', keyHint: 'sk-…' },
  gemini: { label: 'Google (Gemini)', defaultModel: '', console: 'aistudio.google.com', keyHint: 'AIza…' },
};
export const STT_INFO: Record<STTKind, { label: string; console: string }> = {
  deepgram: { label: 'Deepgram (recomendado: diarización y español)', console: 'console.deepgram.com' },
  openai: { label: 'OpenAI (transcripción)', console: 'platform.openai.com' },
};

const base = (envName: string, dflt: string) => (process.env[envName] || dflt).replace(/\/$/, '');

async function http(provider: string, url: string, init: RequestInit): Promise<unknown> {
  let r: Response;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) }); } catch { throw new Error(`No se pudo conectar con ${provider}`); }
  const raw = await r.text(); let j: unknown = null; try { j = JSON.parse(raw); } catch { /* no JSON */ }
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) throw new Error(`${provider} rechazó la clave de API (revisá que sea una clave de API válida y con saldo).`);
    if (r.status === 429) throw new Error(`${provider}: límite de uso o saldo agotado en tu cuenta.`);
    const msg = (j as { error?: { message?: string } | string } | null)?.error;
    throw new Error(`${provider} respondió ${r.status}${typeof msg === 'string' ? ': ' + msg : msg?.message ? ': ' + msg.message : ''}`.slice(0, 300));
  }
  return j;
}
const split = (m: ChatMessage[]) => ({ system: m.filter((x) => x.role === 'system').map((x) => x.content).join('\n\n'), rest: m.filter((x) => x.role !== 'system') });

export function makeLLM(kind: LLMKind, apiKey: string, model: string): LLMProvider {
  if (kind === 'anthropic') return { id: 'anthropic', async complete({ messages, maxTokens }) {
    const { system, rest } = split(messages);
    const j = (await http('Anthropic', `${base('ANTHROPIC_BASE_URL', 'https://api.anthropic.com')}/v1/messages`, { method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: maxTokens ?? 2000, system, messages: rest.map((m) => ({ role: m.role, content: m.content })) }) })) as
      { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; model?: string };
    return { text: (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join(''), tokensIn: j.usage?.input_tokens ?? 0, tokensOut: j.usage?.output_tokens ?? 0, model: j.model ?? model };
  } };
  if (kind === 'openai') return { id: 'openai', async complete({ messages, json, maxTokens }) {
    const j = (await http('OpenAI', `${base('OPENAI_BASE_URL', 'https://api.openai.com')}/v1/chat/completions`, { method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages, max_completion_tokens: maxTokens ?? 2000, ...(json ? { response_format: { type: 'json_object' } } : {}) }) })) as
      { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; model?: string };
    return { text: j.choices?.[0]?.message?.content ?? '', tokensIn: j.usage?.prompt_tokens ?? 0, tokensOut: j.usage?.completion_tokens ?? 0, model: j.model ?? model };
  } };
  return { id: 'gemini', async complete({ messages, json, maxTokens }) {
    const { system, rest } = split(messages);
    const j = (await http('Google Gemini', `${base('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com')}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents: rest.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: maxTokens ?? 2000, ...(json ? { responseMimeType: 'application/json' } : {}) } }) })) as
      { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
    return { text: (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(''), tokensIn: j.usageMetadata?.promptTokenCount ?? 0, tokensOut: j.usageMetadata?.candidatesTokenCount ?? 0, model };
  } };
}

export function makeSTT(kind: STTKind, apiKey: string): STTProvider {
  if (kind === 'deepgram') return { id: 'deepgram', async transcribe(audio, mime, lang = 'es') {
    const j = (await http('Deepgram', `${base('DEEPGRAM_BASE_URL', 'https://api.deepgram.com')}/v1/listen?model=nova-3&language=${encodeURIComponent(lang)}&smart_format=true&diarize=true&punctuate=true`, { method: 'POST',
      headers: { authorization: `Token ${apiKey}`, 'content-type': mime || 'audio/webm' }, body: new Uint8Array(audio) })) as
      { results?: { channels?: { alternatives?: { transcript?: string; words?: { word: string; punctuated_word?: string; speaker?: number }[] }[] }[] } };
    const alt = j.results?.channels?.[0]?.alternatives?.[0];
    const segments: { speaker: number; text: string }[] = [];
    for (const w of alt?.words ?? []) { const sp = w.speaker ?? 0; const t = w.punctuated_word ?? w.word; const last = segments[segments.length - 1]; if (last && last.speaker === sp) last.text += ' ' + t; else segments.push({ speaker: sp, text: t }); }
    return { text: (alt?.transcript ?? '').trim(), segments };
  } };
  return { id: 'openai', async transcribe(audio, mime, lang = 'es') {
    const fd = new FormData(); fd.append('file', new Blob([new Uint8Array(audio)], { type: mime || 'audio/webm' }), 'audio.webm'); fd.append('model', process.env.OPENAI_STT_MODEL || 'whisper-1'); fd.append('language', lang);
    const j = (await http('OpenAI', `${base('OPENAI_BASE_URL', 'https://api.openai.com')}/v1/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: fd })) as { text?: string };
    return { text: (j.text ?? '').trim() };
  } };
}

/** Validación real de credenciales (una llamada mínima) antes de guardarlas. */
export async function verifyLLM(kind: LLMKind, key: string, model: string) {
  await makeLLM(kind, key, model).complete({ messages: [{ role: 'user', content: 'Respondé sólo: ok' }], maxTokens: 16 });
}
export async function verifySTT(kind: STTKind, key: string) {
  if (kind === 'deepgram') await http('Deepgram', `${base('DEEPGRAM_BASE_URL', 'https://api.deepgram.com')}/v1/auth/token`, { headers: { authorization: `Token ${key}` } });
  else await http('OpenAI', `${base('OPENAI_BASE_URL', 'https://api.openai.com')}/v1/models`, { headers: { authorization: `Bearer ${key}` } });
}
