import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

const reqs: { url: string; headers: IncomingMessage['headers']; body: string }[] = [];
const srv = createServer(async (rq, rs) => {
  const chunks: Buffer[] = []; for await (const c of rq) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks).toString('latin1'); reqs.push({ url: rq.url!, headers: rq.headers, body });
  const send = (code: number, o: unknown) => { rs.writeHead(code, { 'content-type': 'application/json' }); rs.end(JSON.stringify(o)); };
  const key = String(rq.headers['x-api-key'] ?? rq.headers['x-goog-api-key'] ?? rq.headers.authorization ?? '');
  if (key.includes('BAD')) return send(401, { error: { message: 'invalid key' } });
  if (key.includes('LIMIT')) return send(429, { error: { message: 'quota' } });
  if (rq.url!.startsWith('/v1/messages')) return send(200, { model: 'claude-x', content: [{ type: 'text', text: '{"ok":1}' }], usage: { input_tokens: 11, output_tokens: 7 } });
  if (rq.url!.startsWith('/v1/chat/completions')) return send(200, { model: 'gpt-x', choices: [{ message: { content: '{"ok":2}' } }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
  if (rq.url!.includes(':generateContent')) return send(200, { candidates: [{ content: { parts: [{ text: '{"ok":3}' }] } }], usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 } });
  if (rq.url!.startsWith('/v1/listen')) return send(200, { results: { channels: [{ alternatives: [{ transcript: 'hola buenas tardes me duele el pecho', words: [
    { word: 'hola', punctuated_word: 'Hola', speaker: 0 }, { word: 'buenas', punctuated_word: 'buenas', speaker: 0 }, { word: 'me', speaker: 1 }, { word: 'duele', speaker: 1 }] }] }] } });
  if (rq.url!.startsWith('/v1/audio/transcriptions')) return send(200, { text: 'texto whisper' });
  if (rq.url!.startsWith('/v1/auth/token') || rq.url!.startsWith('/v1/models')) return send(200, {});
  send(404, {});
});
await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
Object.assign(process.env, { ANTHROPIC_BASE_URL: url, OPENAI_BASE_URL: url, GEMINI_BASE_URL: url, DEEPGRAM_BASE_URL: url });
const { makeLLM, makeSTT, verifyLLM, verifySTT } = await import('../src/modules/ai/adapters.ts');
const msgs = [{ role: 'system' as const, content: 'SYS' }, { role: 'user' as const, content: 'USR' }];
const last = () => reqs[reqs.length - 1];

test('Anthropic: cabeceras, system aparte, parseo y uso', async () => {
  const r = await makeLLM('anthropic', 'sk-ant-KEY', 'claude-sonnet-5-5').complete({ messages: msgs, maxTokens: 50 });
  assert.equal(last().url, '/v1/messages'); assert.equal(last().headers['x-api-key'], 'sk-ant-KEY'); assert.ok(last().headers['anthropic-version']);
  const b = JSON.parse(last().body); assert.equal(b.system, 'SYS'); assert.deepEqual(b.messages, [{ role: 'user', content: 'USR' }]); assert.equal(b.max_tokens, 50);
  assert.deepEqual([r.text, r.tokensIn, r.tokensOut], ['{"ok":1}', 11, 7]);
});
test('OpenAI: bearer, JSON mode y parseo', async () => {
  const r = await makeLLM('openai', 'sk-KEY', 'gpt-test').complete({ messages: msgs, json: true });
  assert.equal(last().headers.authorization, 'Bearer sk-KEY'); const b = JSON.parse(last().body);
  assert.deepEqual(b.response_format, { type: 'json_object' }); assert.equal(b.model, 'gpt-test'); assert.deepEqual([r.text, r.tokensIn, r.tokensOut], ['{"ok":2}', 5, 3]);
});
test('Gemini: clave en cabecera (no en la URL), systemInstruction y parseo', async () => {
  const r = await makeLLM('gemini', 'AIzaKEY', 'gem-test').complete({ messages: msgs, json: true });
  assert.ok(!last().url.includes('AIzaKEY'), 'la clave no va en la URL'); assert.equal(last().headers['x-goog-api-key'], 'AIzaKEY');
  const b = JSON.parse(last().body); assert.equal(b.systemInstruction.parts[0].text, 'SYS'); assert.equal(b.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual([r.text, r.tokensIn, r.tokensOut], ['{"ok":3}', 4, 2]);
});
test('Deepgram: diarización → segmentos por hablante', async () => {
  const r = await makeSTT('deepgram', 'DGKEY').transcribe(Buffer.from('audio'), 'audio/webm', 'es');
  assert.ok(last().url.includes('diarize=true') && last().url.includes('language=es')); assert.equal(last().headers.authorization, 'Token DGKEY');
  assert.deepEqual(r.segments, [{ speaker: 0, text: 'Hola buenas' }, { speaker: 1, text: 'me duele' }]);
});
test('OpenAI STT: multipart con modelo e idioma', async () => {
  const r = await makeSTT('openai', 'sk-KEY').transcribe(Buffer.from('audio'), 'audio/webm', 'es');
  assert.equal(r.text, 'texto whisper'); assert.ok(last().body.includes('name="language"') && last().body.includes('whisper-1'));
});
test('errores: clave inválida y límite se explican sin filtrar la clave', async () => {
  await assert.rejects(verifyLLM('anthropic', 'BAD-KEY', 'm'), (e: Error) => /rechazó la clave/.test(e.message) && !e.message.includes('BAD-KEY'));
  await assert.rejects(verifyLLM('openai', 'LIMIT-KEY', 'm'), /límite de uso o saldo/);
  await assert.rejects(verifySTT('deepgram', 'BAD'), /rechazó la clave/);
  await verifySTT('openai', 'ok-key'); await verifyLLM('gemini', 'ok-key', 'm');
});
test.after(() => srv.close());
