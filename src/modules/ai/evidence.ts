import type { Reference } from './types';

/**
 * Recuperación REAL de bibliografía desde PubMed (NCBI E-utilities, gratuito).
 * Las referencias devueltas existen en PubMed; su relevancia para el caso NO está garantizada y el "tipo de publicación"
 * es un metadato de PubMed, no un nivel de evidencia graduado (GRADE/Oxford). Nunca se generan referencias por memoria del modelo.
 */
const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const cache = new Map<string, { at: number; refs: Reference[] }>();
const TTL = 24 * 3600_000;

const KEEP = ['Meta-Analysis', 'Systematic Review', 'Practice Guideline', 'Guideline', 'Randomized Controlled Trial', 'Review', 'Consensus Development Conference'];
export const PUBTYPE_ES: Record<string, string> = {
  'Meta-Analysis': 'Metaanálisis', 'Systematic Review': 'Revisión sistemática', 'Practice Guideline': 'Guía de práctica clínica', Guideline: 'Guía',
  'Randomized Controlled Trial': 'Ensayo clínico aleatorizado', Review: 'Revisión', 'Consensus Development Conference': 'Consenso',
};

async function getJson(path: string, params: Record<string, string>) {
  const u = new URL(`${BASE}/${path}`);
  Object.entries({ retmode: 'json', tool: 'hidoc', ...params, ...(process.env.NCBI_API_KEY ? { api_key: process.env.NCBI_API_KEY } : {}) }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`PubMed ${r.status}`);
  return r.json();
}

export async function searchPubMed(query: string, max = 3): Promise<Reference[]> {
  const key = `${query}|${max}`;
  const c = cache.get(key); if (c && Date.now() - c.at < TTL) return c.refs;
  try {
    const filtered = `(${query}) AND (guideline[pt] OR practice guideline[pt] OR systematic review[pt] OR meta-analysis[pt]) AND humans[mh] AND (english[la] OR spanish[la])`;
    let ids: string[] = (await getJson('esearch.fcgi', { db: 'pubmed', term: filtered, retmax: String(max), sort: 'relevance' })).esearchresult?.idlist ?? [];
    if (!ids.length) ids = (await getJson('esearch.fcgi', { db: 'pubmed', term: `${query} AND humans[mh]`, retmax: String(max), sort: 'relevance' })).esearchresult?.idlist ?? [];
    if (!ids.length) return [];
    const sum = (await getJson('esummary.fcgi', { db: 'pubmed', id: ids.join(',') })).result ?? {};
    const refs = ids.filter((id) => sum[id]).map((id): Reference => ({
      pmid: id, title: String(sum[id].title ?? '').replace(/\.$/, ''), journal: String(sum[id].fulljournalname ?? sum[id].source ?? ''),
      year: String(sum[id].pubdate ?? '').slice(0, 4), url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      pubTypes: (sum[id].pubtype as string[] ?? []).filter((t) => KEEP.includes(t)),
    }));
    cache.set(key, { at: Date.now(), refs });
    return refs;
  } catch (e) { if (process.env.AI_DEBUG) console.error("PubMed error:", e); return []; } // sin red o límite de tasa: el análisis continúa sin bibliografía (se informa)
}
