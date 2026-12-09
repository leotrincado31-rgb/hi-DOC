import { getLLM, ProviderNotConfigured } from './provider';
import { makeLLMAnalyzer } from './llm-analyzer';
import { RulesAnalyzer } from './rules';
import type { ClinicalAnalyzer } from './types';

/** Usa IA generativa si hay un proveedor configurado; si no, el motor de reglas (se informa al médico cuál está activo). */
export function getAnalyzer(): ClinicalAnalyzer {
  try { return makeLLMAnalyzer(getLLM()); }
  catch (e) { if (e instanceof ProviderNotConfigured) return RulesAnalyzer; throw e; }
}
