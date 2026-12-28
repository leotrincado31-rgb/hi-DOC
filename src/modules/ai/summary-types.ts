export const SUMMARY_SECTIONS = ['diagnoses', 'medication', 'studies', 'timeline', 'attention'] as const;
export type SummarySection = (typeof SUMMARY_SECTIONS)[number];
export const SUMMARY_LABEL: Record<SummarySection, string> = {
  diagnoses: 'Antecedentes y diagnósticos', medication: 'Medicación', studies: 'Estudios y procedimientos',
  timeline: 'Evolución cronológica', attention: 'Puntos de atención y datos faltantes',
};
export type SummaryPeriod = 'last' | 'year' | 'all';
export type Summary = {
  engine: 'rules' | 'llm'; sections: Record<SummarySection, string[]>; recordCount: number; omittedRecords: number; discarded: number;
  usage?: { provider: string; model: string; tokensIn: number; tokensOut: number };
};
