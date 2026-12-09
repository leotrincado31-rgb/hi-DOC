export type Origin = 'PATIENT' | 'DOCUMENTED' | 'PROFESSIONAL';
export type Item = { text: string; origin: Origin };
export const SECTIONS = ['reason', 'presentIllness', 'personalHistory', 'surgicalHistory', 'familyHistory', 'medication', 'allergies', 'priorStudies',
  'positiveSymptoms', 'negativeSymptoms', 'alarmSigns', 'exam', 'differentials', 'plan'] as const;
export type Section = (typeof SECTIONS)[number];
export type Extracted = Record<Section, Item[]>;
export const SECTION_LABEL: Record<Section, string> = {
  reason: 'Motivo de consulta', presentIllness: 'Enfermedad actual', personalHistory: 'Antecedentes personales patológicos', surgicalHistory: 'Antecedentes quirúrgicos',
  familyHistory: 'Antecedentes familiares', medication: 'Medicación habitual', allergies: 'Alergias', priorStudies: 'Estudios previos', positiveSymptoms: 'Síntomas positivos',
  negativeSymptoms: 'Síntomas negativos', alarmSigns: 'Signos de alarma', exam: 'Examen físico', differentials: 'Diagnósticos posibles', plan: 'Conducta médica',
};
export const emptyExtracted = (): Extracted => Object.fromEntries(SECTIONS.map((s) => [s, []])) as unknown as Extracted;

export type SuggestionKind = 'QUESTION' | 'DIFFERENTIAL' | 'STUDY' | 'INTERACTION' | 'ALARM' | 'REFERRAL' | 'INCONSISTENCY' | 'ALLERGY' | 'INFO';
export type Suggestion = { kind: SuggestionKind; content: string; rationale?: string; evidenceLevel?: string; refIdx?: number };
export type Reference = { pmid: string; title: string; journal: string; year: string; url: string; pubTypes: string[] };
export type PatientContext = { ageYears: number | null; sex: string | null; allergies: string[]; medications: string[] };
export type AnalysisInput = { transcript: string; patient: PatientContext; question?: string };
export type AnalysisResult = {
  engine: 'rules' | 'llm'; extracted: Extracted; suggestions: Suggestion[]; references: Reference[]; safetyAlerts: string[];
  answer?: string; limitations: string; usage?: { provider: string; model: string; tokensIn: number; tokensOut: number };
};
export interface ClinicalAnalyzer { readonly id: 'rules' | 'llm'; readonly label: string; analyze(i: AnalysisInput, patientNames?: string[]): Promise<AnalysisResult>; }
