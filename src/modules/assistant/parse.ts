import { localParts, toUtc } from '@/modules/agenda/slots';

export type IntentKind = 'agenda' | 'slots' | 'book' | 'reschedule' | 'cancel' | 'find' | 'history' | 'message' | 'help' | 'unknown';
export type DayPart = 'morning' | 'afternoon';
/** Fechas locales del consultorio en AAAA-MM-DD; hora en minutos desde medianoche. */
export type Intent = { kind: IntentKind; date?: string; days?: number; time?: number; part?: DayPart; text?: string };

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const WD = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const ymd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
export const dayStart = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return toUtc(y, m - 1, d, 0); };

function parseDate(t: string, now: Date): string | undefined {
  const n = localParts(now), at = (k: number) => ymd(n.y, n.m, n.d + k), today = at(0);
  const valid = (y: number, m: number, d: number) => { const r = ymd(y, m, d); return Number(r.slice(8)) === d && Number(r.slice(5, 7)) === m + 1 ? r : undefined; };
  // Sin año: la próxima vez que ocurra esa fecha
  const next = (m: number, d: number) => { const r = valid(n.y, m, d); return r && r < today ? valid(n.y + 1, m, d) : r; };
  let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/); if (m) return valid(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/); if (m) return m[3] ? valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]) : next(+m[2] - 1, +m[1]);
  m = t.match(new RegExp(`\\b(\\d{1,2}) de (${MO.join('|')}|setiembre)(?: (?:de |del )?(\\d{4}))?\\b`));
  if (m) { const mo = m[2] === 'setiembre' ? 8 : MO.indexOf(m[2]); return m[3] ? valid(+m[3], mo, +m[1]) : next(mo, +m[1]); }
  if (/\bpasado manana\b/.test(t)) return at(2);
  if (/(?<!\b(?:la|esta) )\bmanana\b/.test(t)) return at(1); // «mañana» (día), no «a la mañana» (momento)
  if (/\bhoy\b|\besta (?:manana|tarde)\b/.test(t)) return today;
  m = t.match(new RegExp(`\\b(${WD.join('|')})\\b`));
  if (m) return at((WD.indexOf(m[1]) - n.wd + 7) % 7 || 7); // el próximo; si es hoy, dentro de una semana («hoy» se dice «hoy»)
}
function parseTime(t: string): number | undefined {
  const m = t.match(/\b(\d{1,2}):(\d{2})\b/) ?? t.match(/\ba las? (\d{1,2})(?: y (media|cuarto))?\b/) ?? t.match(/\b(\d{1,2})(?: y (media|cuarto))? ?(?:hs?|horas)\b/);
  if (!m) return;
  let h = +m[1]; const min = m[2] === 'media' ? 30 : m[2] === 'cuarto' ? 15 : Number(m[2] ?? 0);
  if (h < 12 && (/\b(?:de|por|a) la (?:tarde|noche)\b/.test(t) || (h >= 1 && h <= 6))) h += 12; // «a las 3» en un consultorio es 15:00
  return h < 24 && min < 60 ? h * 60 + min : undefined;
}
const KINDS: [IntentKind, RegExp][] = [
  ['message', /\b(?:envia|enviale|enviar|manda|mandale|mandar|avisa|avisale|avisar|escribile|escribi|decile)\b/],
  ['reschedule', /\b(?:reagend|reprogram|pasa(?:le|lo|la|me)?\b|move|muev|cambi)\w*/],
  ['cancel', /\b(?:cancel|anul|elimin|borr|suspend)\w*/],
  ['slots', /\b(?:libres?|disponib\w*|huecos?|lugar(?:es)?)\b/],
  ['book', /\b(?:agend(?:a|ar|ame|ale|alo|ala)|reserv\w*|anota\w*|turno (?:para|a)\b|da(?:le|me|r)? (?:un )?turno|nuevo turno)\b/],
  ['agenda', /\b(?:agenda|turnos?|pacientes tengo|a quien (?:veo|atiendo)|que tengo)\b/],
  ['history', /\b(?:historia|historial|ficha|ultima consulta|hc)\b/],
  ['find', /\b(?:busca\w*|encontra\w*|paciente|pacientes|datos de|telefono de)\b/],
  ['help', /\b(?:ayuda|que podes|que sabes|como funciona)\b/],
];

export function parseIntent(raw: string, now = new Date()): Intent {
  const colon = raw.search(/:(?!\d)/); // «avisale a Paula: …» → lo que sigue es el mensaje, no una orden
  const t = norm(colon > 0 ? raw.slice(0, colon) : raw).replace(/\s+/g, ' ').trim();
  let kind = KINDS.find(([, r]) => r.test(t))?.[0] ?? 'unknown';
  if (colon < 0 && kind === 'message' && /\bturno\b/.test(t) && !/\bque\b/.test(t)) kind = 'unknown';
  const i: Intent = { kind };
  const target = kind === 'reschedule' ? t.replace(/^.*?\b(?:del|de el)\b(?=.*\b(?:al|para el|a las?)\b)[^]*?(?=\b(?:al|para el|a las?)\b)/, '') : t; // «del martes al jueves» → jueves
  const date = parseDate(target, now), time = parseTime(target);
  if (date) i.date = date; if (time != null) i.time = time;
  if (/\b(?:a|por|de|en) la manana\b|\besta manana\b/.test(target)) i.part = 'morning';
  else if (/\b(?:a|por|de|en) la tarde\b|\besta tarde\b/.test(target)) i.part = 'afternoon';
  if (/\bsemana\b/.test(t)) i.days = 7;
  if (kind === 'message') { const q = colon > 0 ? raw.slice(colon + 1) : raw.match(/\bque\s+(.+)$/i)?.[1] ?? ''; i.text = q.trim().slice(0, 500) || undefined; }
  return i;
}

/** Pacientes del médico nombrados en el texto. Exige coincidencia de palabra completa; prioriza a quien coincide en más palabras. */
export function matchPatients<T extends { firstName: string; lastName: string }>(text: string, list: T[]): T[] {
  const words = new Set(norm(text).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 1)); // los términos de fecha no cuentan como nombre
  const scored = list.map((p) => { const f = norm(p.firstName).split(/\s+/), l = norm(p.lastName).split(/\s+/); const hit = (a: string[]) => a.filter((w) => w.length > 1 && words.has(w)).length; return { p, s: hit(f) + hit(l) * 1.5 }; }).filter((x) => x.s > 0);
  const top = Math.max(0, ...scored.map((x) => x.s));
  return scored.filter((x) => x.s === top).map((x) => x.p);
}
