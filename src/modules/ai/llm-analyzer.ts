import { z } from 'zod';
import { CLINICAL_GUARDRAILS, getLLM, type LLMProvider } from './provider';
import { SECTIONS, emptyExtracted, type AnalysisInput, type AnalysisResult, type ClinicalAnalyzer, type Reference, type Suggestion } from './types';
import { deidentify } from './deidentify';
import { searchPubMed } from './evidence';
import { detectTopics, extract } from './rules';

const item = z.object({ text: z.string().min(1).max(400), origin: z.enum(['PATIENT', 'DOCUMENTED', 'PROFESSIONAL']) });
const outSchema = z.object({
  extracted: z.object(Object.fromEntries(SECTIONS.map((s) => [s, z.array(item).max(30).default([])])) as Record<string, z.ZodDefault<z.ZodArray<typeof item>>>).partial(),
  suggestions: z.array(z.object({
    kind: z.enum(['QUESTION', 'DIFFERENTIAL', 'STUDY', 'INTERACTION', 'ALARM', 'REFERRAL', 'INCONSISTENCY', 'ALLERGY', 'INFO']),
    content: z.string().min(1).max(500), rationale: z.string().max(600).optional(), refIdx: z.number().int().optional(),
  })).max(40).default([]),
  safetyAlerts: z.array(z.string().max(300)).max(10).default([]),
  answer: z.string().max(3000).optional(),
});

const FORMAT = `Respondé SOLO con un objeto JSON válido con esta forma:
{"extracted":{"<sección>":[{"text":"...","origin":"PATIENT|DOCUMENTED|PROFESSIONAL"}]},"suggestions":[{"kind":"QUESTION|DIFFERENTIAL|STUDY|INTERACTION|ALARM|REFERRAL|INCONSISTENCY|ALLERGY|INFO","content":"...","rationale":"...","refIdx":0}],"safetyAlerts":["..."],"answer":"..."}
Secciones válidas: ${SECTIONS.join(', ')}.
- "extracted": sólo información que aparece TEXTUALMENTE en la consulta. Si no se mencionó, dejá la sección vacía. No completes con suposiciones.
- "origin": PATIENT = lo referido por el paciente; DOCUMENTED = proviene de estudios/registros mencionados; PROFESSIONAL = hallazgos o conducta del médico.
- "refIdx": índice (desde 0) de la lista "references" provista, SOLO si esa referencia respalda de verdad la sugerencia. Nunca inventes referencias ni niveles de evidencia.
- "answer": respuesta a "question" si la hay; si no sabés, decilo.`;

export function makeLLMAnalyzer(llm: LLMProvider, retrieve: (q: string, n: number) => Promise<Reference[]> = searchPubMed): ClinicalAnalyzer {
  return {
    id: 'llm', label: `IA generativa (${llm.id})`,
    async analyze({ transcript, patient, question }: AnalysisInput, names: string[] = []): Promise<AnalysisResult> {
      const topics = detectTopics(extract(transcript).cleanPositive);
      const references = (await Promise.all(topics.slice(0, 3).map((t) => retrieve(t.query, 3)))).flat().filter((r, i, a) => a.findIndex((x) => x.pmid === r.pmid) === i).slice(0, 8);
      const ctx = { patient: { ageYears: patient.ageYears, sex: patient.sex, allergies: patient.allergies, medications: patient.medications },
        transcript: deidentify(transcript, names), question: question ? deidentify(question, names) : null,
        references: references.map((r, i) => ({ refIdx: i, title: r.title, journal: r.journal, year: r.year, types: r.pubTypes })) };
      const res = await llm.complete({ json: true, maxTokens: 2500, messages: [{ role: 'system', content: `${CLINICAL_GUARDRAILS}\n\n${FORMAT}` }, { role: 'user', content: JSON.stringify(ctx) }] });
      let parsed: z.infer<typeof outSchema>;
      try { parsed = outSchema.parse(JSON.parse(res.text.replace(/^```json\s*|```$/g, '').trim())); }
      catch { throw new Error('La IA devolvió una respuesta con formato inválido. Reintentá.'); }
      const extracted = emptyExtracted();
      for (const s of SECTIONS) extracted[s] = (parsed.extracted[s] ?? []);
      // Anti-alucinación: una referencia sólo es válida si pertenece a las realmente recuperadas; el "nivel" viene del tipo de publicación de PubMed
      const suggestions: Suggestion[] = parsed.suggestions.map((s) => {
        const ok = s.refIdx != null && s.refIdx >= 0 && s.refIdx < references.length;
        return { kind: s.kind, content: s.content, rationale: s.rationale, ...(ok ? { refIdx: s.refIdx, evidenceLevel: references[s.refIdx!].pubTypes.join(', ') || undefined } : {}) };
      });
      return { engine: 'llm', extracted, suggestions, references, safetyAlerts: parsed.safetyAlerts, answer: parsed.answer, usage: { provider: llm.id, model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut },
        limitations: 'Generado por un modelo de IA: puede contener errores u omisiones. Las referencias provienen de una búsqueda en PubMed y su relevancia no está graduada. Revisar siempre con criterio clínico.' };
    },
  } as ClinicalAnalyzer;
}
