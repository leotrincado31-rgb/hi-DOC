import { test } from 'node:test';
import assert from 'node:assert/strict';
const { RulesAnalyzer, extract } = await import('../src/modules/ai/rules.ts');
const { deidentify } = await import('../src/modules/ai/deidentify.ts');
const { makeLLMAnalyzer } = await import('../src/modules/ai/llm-analyzer.ts');
const { searchPubMed } = await import('../src/modules/ai/evidence.ts');
const pt = { ageYears: 58, sex: 'M', allergies: ['penicilina'], medications: ['enalapril'] };

test('extracción: sólo lo explícito, con origen y negaciones', () => {
  const t = 'Motivo: dolor torácico de 2 días\nPaciente: Refiere disnea al subir escaleras. Niega fiebre y tos.\nExamen físico: TA 140/90; FC 88\nDx: angina a descartar';
  const { extracted: e } = extract(t);
  assert.equal(e.reason[0].origin, 'PATIENT');
  assert.equal(extract('Paciente: Consulta por tos seca desde hace una semana').extracted.reason[0].text, 'tos seca');
  assert.ok(e.positiveSymptoms.some((x) => /disnea/.test(x.text) && x.origin === 'PATIENT'));
  assert.ok(e.negativeSymptoms.some((x) => /fiebre/.test(x.text)) && e.negativeSymptoms.some((x) => /tos/.test(x.text)));
  assert.equal(e.exam.length, 2); assert.equal(e.exam[0].origin, 'PROFESSIONAL');
  assert.equal(e.personalHistory.length, 0, 'no inventa antecedentes que no se mencionaron');
  assert.equal(e.surgicalHistory.length + e.familyHistory.length + e.allergies.length, 0);
});
test('reglas: dolor torácico → checklist y alarmas; negado no dispara síndrome', async () => {
  const r = await RulesAnalyzer.analyze({ transcript: 'Paciente: Consulta por dolor torácico opresivo que se irradia al brazo izquierdo', patient: pt });
  assert.ok(r.suggestions.some((s) => s.kind === 'QUESTION' && /irradiación/i.test(s.content)));
  assert.ok(r.suggestions.some((s) => s.kind === 'DIFFERENTIAL')); assert.ok(r.safetyAlerts.some((a) => /irradiación/i.test(a)));
  const n = await RulesAnalyzer.analyze({ transcript: 'Paciente: Niega dolor torácico. Consulta por control', patient: pt });
  assert.equal(n.suggestions.filter((s) => s.kind === 'QUESTION').length, 0);
});
test('reglas: alergia mencionada e inconsistencias con el registro', async () => {
  const r = await RulesAnalyzer.analyze({ transcript: 'Paciente: Niega alergias. Tos persistente hace 4 semanas\nDr: Indico amoxicilina y penicilina benzatínica', patient: pt });
  assert.ok(r.suggestions.some((s) => s.kind === 'ALLERGY')); assert.ok(r.suggestions.some((s) => s.kind === 'INCONSISTENCY'));
  assert.ok(r.suggestions.some((s) => s.kind === 'QUESTION' && /tabaquismo/i.test(s.content)));
});
test('reglas: pregunta libre → informa que requiere IA (no inventa respuesta)', async () => {
  const r = await RulesAnalyzer.analyze({ transcript: 'x', patient: pt, question: '¿Qué dosis de X?' });
  assert.ok(r.suggestions.some((s) => /requiere un proveedor de IA/.test(s.content))); assert.equal(r.answer, undefined);
});
test('desidentificación: nombre (con/sin acentos), DNI, teléfono, email', () => {
  const o = deidentify('Paula Pérez, DNI 30.123.456, tel 11 5555 1234, paula@mail.com. perez refiere tos. Pérezoso no se toca', ['Paula', 'Pérez']);
  assert.ok(!/Paula|Pérez\b|30\.123|5555|@/.test(o), o); assert.ok(/Pérezoso/.test(o), 'no reemplaza palabras que sólo contienen el nombre');
});
test('LLM: descarta referencias inventadas, valida formato y usa sólo evidencia recuperada', async () => {
  const ref = { pmid: '1', title: 'Guía real', journal: 'J', year: '2023', url: 'u', pubTypes: ['Practice Guideline'] };
  const fake = (text: string) => ({ id: 'fake', complete: async () => ({ text, tokensIn: 1, tokensOut: 1, model: 'f' }) });
  const good = JSON.stringify({ extracted: { reason: [{ text: 'dolor torácico', origin: 'PATIENT' }] }, suggestions: [
    { kind: 'STUDY', content: 'ECG', refIdx: 0 }, { kind: 'STUDY', content: 'Algo', refIdx: 7 }, { kind: 'QUESTION', content: 'Irradiación?' }], safetyAlerts: [] });
  const a = makeLLMAnalyzer(fake(good) as never, async () => [ref]);
  const r = await a.analyze({ transcript: 'Paciente: dolor torácico opresivo', patient: pt }, ['Paula']);
  assert.equal(r.suggestions[0].refIdx, 0); assert.equal(r.suggestions[0].evidenceLevel, 'Practice Guideline');
  assert.equal(r.suggestions[1].refIdx, undefined, 'refIdx fuera de rango descartado'); assert.equal(r.suggestions[1].evidenceLevel, undefined);
  await assert.rejects(makeLLMAnalyzer(fake('no es json') as never, async () => []).analyze({ transcript: 'x', patient: pt }));
  let sent = ''; const spy = { id: 's', complete: async (o: { messages: { content: string }[] }) => { sent = o.messages[1].content; return { text: '{"extracted":{},"suggestions":[]}', tokensIn: 1, tokensOut: 1, model: 'm' }; } };
  await makeLLMAnalyzer(spy as never, async () => []).analyze({ transcript: 'Paula Pérez tel 11 5555 1234 tos', patient: pt }, ['Paula', 'Pérez']);
  assert.ok(!/Paula|Pérez|5555/.test(sent), 'el proveedor no recibe identificadores');
});
test('PubMed real: devuelve referencias con PMID y URL verificables', async (t) => {
  const refs = await searchPubMed('chronic cough adults diagnosis management', 3);
  if (!refs.length) return t.skip('sin acceso a PubMed desde este entorno');
  assert.ok(refs.every((r) => /^\d+$/.test(r.pmid) && r.url.endsWith(`${r.pmid}/`) && r.title.length > 5));
  console.log('   PubMed →', refs.map((r) => `${r.pmid} (${r.year}) ${r.title.slice(0, 60)}`).join(' | '));
});
