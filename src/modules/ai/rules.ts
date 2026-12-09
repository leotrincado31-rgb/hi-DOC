import { emptyExtracted, type AnalysisInput, type AnalysisResult, type ClinicalAnalyzer, type Extracted, type Origin, type Section, type Suggestion } from './types';
import { searchPubMed } from './evidence';

/**
 * MOTOR DE REGLAS (sin IA generativa). Es el modo por defecto cuando no hay proveedor de IA configurado.
 * - Extrae SÓLO lo que está escrito/dictado de forma explícita (encabezados "Motivo:", "Examen físico:"… y frases "refiere/niega").
 * - Sugiere checklists de semiología general por síndrome; NO son diagnósticos ni conducta, y no citan fuentes por sí mismos.
 * - No responde preguntas libres ni detecta interacciones medicamentosas (requiere base farmacológica / IA).
 */
const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const HEADINGS: [RegExp, Section, Origin][] = [
  [/^motivo(\s+de\s+consulta)?$/, 'reason', 'PATIENT'], [/^(enfermedad\s+actual|ea)$/, 'presentIllness', 'PATIENT'],
  [/^antecedentes(\s+personales)?(\s+patologicos)?$/, 'personalHistory', 'PATIENT'], [/^antecedentes\s+quirurgicos$/, 'surgicalHistory', 'PATIENT'],
  [/^antecedentes\s+familiares$/, 'familyHistory', 'PATIENT'], [/^medicacion(\s+habitual)?$/, 'medication', 'PATIENT'], [/^alergias$/, 'allergies', 'PATIENT'],
  [/^estudios(\s+previos|\s+complementarios)?$/, 'priorStudies', 'DOCUMENTED'], [/^(examen\s+fisico|ef)$/, 'exam', 'PROFESSIONAL'],
  [/^(diagnosticos?(\s+presuntivos?)?|impresion\s+diagnostica|dx)$/, 'differentials', 'PROFESSIONAL'], [/^(conducta|plan|tratamiento|indicaciones)$/, 'plan', 'PROFESSIONAL'],
];

type Topic = { id: string; name: string; trigger: RegExp; questions: string[]; differentials: string[]; studies: string[]; alarms: string[]; query: string };
const TOPICS: Topic[] = [
  { id: 'chest', name: 'Dolor torácico', trigger: /dolor\s+(toracico|de\s+pecho|precordial|opresivo)|opresion\s+(toracica|en\s+el\s+pecho)/,
    questions: ['Características del dolor (opresivo, punzante, quemante), localización e intensidad', 'Irradiación (brazo, mandíbula, espalda)', 'Relación con esfuerzo, reposo, respiración o posición', 'Duración y forma de inicio (brusco/progresivo)', 'Síntomas asociados: disnea, diaforesis, náuseas, palpitaciones, síncope', 'Antecedentes cardiovasculares y factores de riesgo (HTA, DBT, dislipemia, tabaquismo, antecedentes familiares)', 'Antecedentes de inmovilización, cirugía reciente o TVP/TEP'],
    differentials: ['Origen cardiovascular (isquémico, pericárdico, aórtico)', 'Embolia pulmonar', 'Neumotórax / causas pleuropulmonares', 'Origen digestivo (reflujo, espasmo esofágico)', 'Origen musculoesquelético / pared torácica', 'Ansiedad'],
    studies: ['Considerar ECG de 12 derivaciones según el contexto clínico', 'Considerar marcadores de daño miocárdico y radiografía de tórax según presentación'],
    alarms: ['Dolor opresivo en reposo o de inicio reciente', 'Asociado a disnea, síncope, diaforesis o inestabilidad hemodinámica', 'Dolor brusco muy intenso irradiado a espalda'], query: 'acute chest pain evaluation emergency department' },
  { id: 'cough', name: 'Tos persistente', trigger: /\btos\b.*(persistente|cronica|semanas|meses)|(persistente|cronica).*\btos\b|tos\s+hace\s+\d+\s+(semanas|meses)/,
    questions: ['Duración y evolución (aguda <3 sem, subaguda, crónica >8 sem)', 'Productiva o seca; características del esputo', 'Fiebre, sudoración nocturna, pérdida de peso', 'Disnea, sibilancias, dolor torácico', 'Tabaquismo, exposición ocupacional o ambiental', 'Antecedentes respiratorios (asma, EPOC, TBC) y contactos', 'Medicación (p. ej. IECA) y síntomas de reflujo o goteo posnasal', 'Estudios previos (radiografía, espirometría)'],
    differentials: ['Posinfecciosa', 'Asma / hiperreactividad bronquial', 'Reflujo gastroesofágico', 'Síndrome de tos de vía aérea superior', 'Efecto adverso de medicación', 'EPOC / patología pulmonar estructural'],
    studies: ['Considerar radiografía de tórax si la tos es persistente o hay signos de alarma', 'Considerar espirometría según sospecha'],
    alarms: ['Hemoptisis', 'Pérdida de peso inexplicada o sudoración nocturna', 'Disnea progresiva', 'Tabaquismo importante con cambio en las características de la tos'], query: 'chronic cough adults diagnosis management' },
  { id: 'headache', name: 'Cefalea', trigger: /cefalea|dolor\s+de\s+cabeza/,
    questions: ['Inicio (brusco o gradual), frecuencia, duración y patrón temporal', 'Localización, calidad e intensidad', 'Aura, fotofobia, fonofobia, náuseas o vómitos', 'Desencadenantes y factores que alivian', 'Traumatismo reciente, fiebre, rigidez de nuca', 'Cambios visuales o déficit neurológico', 'Uso de analgésicos (frecuencia) y otras medicaciones'],
    differentials: ['Cefalea tensional', 'Migraña', 'Cefalea por uso excesivo de medicación', 'Cefalea secundaria (a descartar según signos de alarma)'],
    studies: ['Neuroimagen sólo si hay signos de alarma o hallazgos focales, según criterio clínico'],
    alarms: ['Cefalea de inicio brusco e intenso ("la peor de la vida")', 'Fiebre con rigidez de nuca', 'Déficit neurológico focal o alteración del sensorio', 'Primera cefalea importante después de los 50 años', 'Antecedente de traumatismo o anticoagulación'], query: 'headache diagnosis red flags adults' },
  { id: 'abdominal', name: 'Dolor abdominal', trigger: /dolor\s+abdominal|dolor\s+(epigastrico|en\s+el\s+abdomen|de\s+panza|de\s+estomago)/,
    questions: ['Localización, inicio, carácter e irradiación', 'Relación con comidas, deposiciones o micción', 'Náuseas, vómitos, fiebre', 'Cambios en el ritmo evacuatorio, sangre en heces o melena', 'Fecha de última menstruación y posibilidad de embarazo', 'Cirugías abdominales previas y medicación (AINEs, anticoagulantes)'],
    differentials: ['Causas gastroduodenales', 'Causas biliares', 'Causas intestinales / apendiculares', 'Causas urinarias', 'Causas ginecológicas según contexto'],
    studies: ['Estudios de laboratorio e imágenes según hallazgos del examen'],
    alarms: ['Abdomen agudo / defensa o rebote', 'Hematemesis, melena o rectorragia', 'Fiebre alta con dolor intenso', 'Embarazo posible con dolor y sangrado'], query: 'acute abdominal pain adults evaluation' },
  { id: 'fever', name: 'Fiebre', trigger: /\bfiebre\b|febricula|sensacion\s+febril/,
    questions: ['Duración, valores máximos y patrón', 'Foco: tos, disuria, diarrea, odinofagia, lesiones cutáneas', 'Contactos, viajes recientes, vacunación', 'Inmunosupresión o comorbilidades', 'Antipiréticos utilizados'],
    differentials: ['Infección de vía respiratoria', 'Infección urinaria', 'Gastroenteritis', 'Otros focos infecciosos'],
    studies: ['Estudios según foco sospechado'],
    alarms: ['Rigidez de nuca, petequias o alteración del sensorio', 'Inmunosupresión o edades extremas', 'Persistencia > 7 días sin foco'], query: 'fever adults evaluation guideline' },
  { id: 'dyspnea', name: 'Disnea', trigger: /disnea|falta\s+de\s+aire|dificultad\s+(para\s+)?respirar|ahogo/,
    questions: ['Inicio (súbito/progresivo) y clase funcional', 'Disnea de reposo, ortopnea o disnea paroxística nocturna', 'Tos, sibilancias, dolor torácico, edemas', 'Antecedentes cardíacos o pulmonares; tabaquismo', 'Inmovilización o cirugía reciente'],
    differentials: ['Causas cardíacas', 'Causas pulmonares obstructivas', 'Embolia pulmonar', 'Neumonía', 'Anemia / otras causas sistémicas'],
    studies: ['Considerar oximetría, radiografía de tórax y estudios según sospecha'],
    alarms: ['Disnea de reposo o de inicio súbito', 'Hipoxemia o taquipnea marcada', 'Dolor torácico o síncope asociado'], query: 'acute dyspnea evaluation adults' },
  { id: 'syncope', name: 'Mareo / síncope', trigger: /sincope|desmayo|perdida\s+de\s+(conocimiento|la\s+conciencia)|mareos?/,
    questions: ['Circunstancias (de pie, esfuerzo, reposo) y pródromos', 'Duración de la pérdida de conciencia y recuperación', 'Palpitaciones, dolor torácico, déficit neurológico', 'Medicación antihipertensiva o psicofármacos', 'Antecedentes cardíacos y familiares de muerte súbita'],
    differentials: ['Origen reflejo / ortostático', 'Origen cardíaco (arritmia, estructural)', 'Origen neurológico', 'Efecto de medicación'],
    studies: ['Considerar ECG y tomas de presión ortostática'],
    alarms: ['Síncope durante el esfuerzo', 'Antecedentes de cardiopatía o muerte súbita familiar', 'Síncope con palpitaciones o dolor torácico'], query: 'syncope evaluation guideline' },
];

const ALARM_TERMS: [RegExp, string][] = [
  [/disnea\s+de\s+reposo|falta\s+de\s+aire\s+en\s+reposo/, 'Disnea de reposo'], [/dolor.*irradia|irradiacion\s+(al|a\s+la|a\s+brazo|a\s+mandibula)/, 'Dolor con irradiación referida'],
  [/sincope|perdida\s+de\s+(conocimiento|la\s+conciencia)/, 'Síncope / pérdida de conocimiento'], [/hemoptisis|tos\s+con\s+sangre|esputo\s+con\s+sangre/, 'Hemoptisis'],
  [/rigidez\s+de\s+nuca/, 'Rigidez de nuca'], [/peor\s+(dolor\s+de\s+)?cabeza\s+de\s+(mi\s+)?vida|cefalea\s+en\s+trueno/, 'Cefalea de inicio brusco e intenso'],
  [/melena|hematemesis|vomitos?\s+con\s+sangre|heces\s+negras/, 'Sangrado digestivo'], [/debilidad\s+(de\s+un\s+lado|en\s+(brazo|pierna))|dificultad\s+para\s+hablar|desviacion\s+de\s+la\s+comisura/, 'Posible déficit neurológico focal'],
  [/ideacion\s+suicida|ganas\s+de\s+morir|quitarme\s+la\s+vida/, 'Ideación suicida'], [/perdida\s+de\s+peso\s+(inexplicada|sin\s+causa)/, 'Pérdida de peso inexplicada'],
];

const split = (s: string) => s.split(/[;]|,\s+(?=[a-záéíóúñ])/i).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
const uniq = (arr: Suggestion[]) => { const seen = new Set<string>(); return arr.filter((s) => (seen.has(s.kind + s.content) ? false : (seen.add(s.kind + s.content), true))); };

export function extract(transcript: string): { extracted: Extracted; cleanPositive: string } {
  const ex = emptyExtracted(); const positive: string[] = [];
  for (const raw of transcript.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    const m = raw.match(/^([^:]{2,40}):\s*(.+)$/);
    const label = m ? strip(m[1]).trim() : '';
    const speaker = /^(paciente|pte)$/.test(label) ? 'PATIENT' : /^(dr|dra|doctor|doctora|medico|medica)$/.test(label) ? 'PROFESSIONAL' : null;
    const heading = m && !speaker ? HEADINGS.find(([re]) => re.test(label)) : undefined;
    if (heading) { for (const t of split(m![2])) ex[heading[1]].push({ text: t, origin: heading[2] }); positive.push(m![2]); continue; }
    const origin: Origin = speaker ?? 'PROFESSIONAL';
    const body = speaker ? m![2] : raw;
    for (const sentence of body.split(/(?<=[.!?])\s+/)) {
      const s = strip(sentence);
      const neg = s.match(/\b(niega|sin)\s+(.+?)(?:[.;]|$)/); const pos = s.match(/\b(refiere|consulta\s+por|manifiesta|presenta)\s+(.+?)(?:[.;]|$)/);
      if (neg && /niega/.test(neg[1])) for (const t of neg[2].split(/,|\sy\s/)) { const x = t.trim(); if (x.length > 2) ex.negativeSymptoms.push({ text: x, origin: speaker === 'PROFESSIONAL' ? 'PROFESSIONAL' : 'PATIENT' }); }
      if (pos && /consulta/.test(pos[1]) && !ex.reason.length) ex.reason.push({ text: pos[2].replace(/\s+(desde|hace)\s.*$/, '').trim(), origin: speaker === 'PROFESSIONAL' ? 'PROFESSIONAL' : 'PATIENT' });
      if (pos) for (const t of pos[2].split(/,|\sy\s/)) { const x = t.trim(); if (x.length > 2) ex.positiveSymptoms.push({ text: x, origin: speaker === 'PROFESSIONAL' ? 'PROFESSIONAL' : 'PATIENT' }); }
      // el texto para detectar síndromes excluye lo negado
      positive.push(sentence.replace(/\b(niega|sin)\s+[^.;]*/gi, ''));
    }
  }
  return { extracted: ex, cleanPositive: positive.join('\n') };
}

export function detectTopics(text: string) { const s = strip(text); return TOPICS.filter((t) => t.trigger.test(s)); }

export const RulesAnalyzer: ClinicalAnalyzer = {
  id: 'rules', label: 'Motor de reglas (sin IA generativa)',
  async analyze({ transcript, patient, question }: AnalysisInput): Promise<AnalysisResult> {
    const { extracted, cleanPositive } = extract(transcript);
    const clean = strip(cleanPositive);
    const suggestions: Suggestion[] = []; const safetyAlerts: string[] = [];
    const topics = detectTopics(cleanPositive);
    for (const t of topics) {
      for (const q of t.questions) suggestions.push({ kind: 'QUESTION', content: q, rationale: `Checklist de semiología general: ${t.name}` });
      for (const d of t.differentials) suggestions.push({ kind: 'DIFFERENTIAL', content: d, rationale: `A considerar ante ${t.name.toLowerCase()}; sin diagnóstico confirmado` });
      for (const s of t.studies) suggestions.push({ kind: 'STUDY', content: s, rationale: 'Depende del contexto clínico y del criterio del profesional' });
      for (const a of t.alarms) suggestions.push({ kind: 'ALARM', content: a, rationale: `Signo de alarma habitual en ${t.name.toLowerCase()}` });
    }
    // Signos de alarma mencionados (no negados)
    for (const [re, label] of ALARM_TERMS) if (re.test(clean)) {
      extracted.alarmSigns.push({ text: label, origin: 'PATIENT' });
      safetyAlerts.push(`Se mencionó: ${label}. Evaluar criterios de urgencia/derivación.`);
    }
    // Contexto del paciente: alergias vs. fármacos mencionados, e inconsistencias con el registro
    for (const al of patient.allergies) { const a = strip(al).trim(); if (a.length >= 3 && clean.includes(a)) {
      safetyAlerts.push(`El paciente tiene registrada alergia a "${al}" y se la menciona en la consulta. Verificar antes de indicar.`);
      suggestions.push({ kind: 'ALLERGY', content: `Alergia registrada: ${al}`, rationale: 'Coincidencia textual con el registro del paciente' }); } }
    if (/niega\s+alergias|sin\s+alergias/.test(strip(transcript)) && patient.allergies.length) suggestions.push({ kind: 'INCONSISTENCY', content: `Se dijo "niega alergias" pero el registro tiene: ${patient.allergies.join(', ')}`, rationale: 'Discrepancia entre la consulta y la historia clínica' });
    if (/no\s+toma\s+(ninguna\s+)?medicacion|niega\s+medicacion/.test(strip(transcript)) && patient.medications.length) suggestions.push({ kind: 'INCONSISTENCY', content: `Se dijo que no toma medicación pero el registro tiene: ${patient.medications.join(', ')}`, rationale: 'Discrepancia entre la consulta y la historia clínica' });
    if (topics.length && patient.ageYears != null) suggestions.push({ kind: 'INFO', content: `Contexto: paciente de ${patient.ageYears} años${patient.sex ? `, sexo ${patient.sex}` : ''}. Tenerlo en cuenta al ponderar las opciones.` });
    if (question) suggestions.push({ kind: 'INFO', content: 'El motor de reglas no responde preguntas libres. Para consultas al agente se requiere un proveedor de IA configurado.' });
    const references = (await Promise.all(topics.slice(0, 2).map((t) => searchPubMed(t.query, 3)))).flat()
      .filter((r, i, a) => a.findIndex((x) => x.pmid === r.pmid) === i);
    return { engine: 'rules', extracted, suggestions: uniq(suggestions), references, safetyAlerts,
      limitations: 'Checklists generales de semiología, no basados en un caso en particular ni en guías específicas. No detecta interacciones medicamentosas ni ajusta por función renal. Bibliografía: resultados de búsqueda en PubMed (existen, pero su relevancia no está garantizada ni graduada). Toda sugerencia debe ser revisada por el médico.' };
  },
};
