import { SECTION_LABEL, type Extracted, type Item, type Section } from './types';

export type Draft = { reason: string; presentIllness: string; history: string; exam: string; impression: string; plan: string; diagnoses: string };
const TAG = { PATIENT: ' (referido por el paciente)', DOCUMENTED: ' (documentado)', PROFESSIONAL: '' } as const;
const line = (label: string, items: Item[]) => (items.length ? `${label}: ${items.map((i) => i.text + TAG[i.origin]).join('; ')}` : '');
const join = (...ls: string[]) => ls.filter(Boolean).join('\n');
const sec = (e: Extracted, s: Section) => line(SECTION_LABEL[s], e[s]);

/**
 * Arma el BORRADOR de historia clínica sólo con lo extraído (nada se completa por inferencia). Distingue el origen de cada dato.
 * Es una propuesta: el médico la revisa, edita y aprueba antes de guardar.
 */
export function buildDraft(e: Extracted): Draft {
  return {
    reason: e.reason.map((i) => i.text).join('; '),
    presentIllness: join(e.presentIllness.map((i) => i.text + TAG[i.origin]).join('\n'), line('Refiere', e.positiveSymptoms), line('Niega', e.negativeSymptoms), line('Signos de alarma mencionados', e.alarmSigns)),
    history: join(sec(e, 'personalHistory'), sec(e, 'surgicalHistory'), sec(e, 'familyHistory'), sec(e, 'medication'), sec(e, 'allergies'), sec(e, 'priorStudies')),
    exam: e.exam.map((i) => i.text).join('\n'),
    impression: e.differentials.length ? `Diagnósticos posibles: ${e.differentials.map((i) => i.text).join('; ')}` : '',
    plan: e.plan.map((i) => i.text).join('\n'),
    diagnoses: e.differentials.map((i) => i.text).join('\n'),
  };
}
