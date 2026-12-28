/** Lectura de planillas CSV de pacientes (Excel en Argentina suele separar con «;» y codificar en Windows-1252). */
export function decodeCsv(bytes: Uint8Array) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '');
  const first = t.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].reduce((best, c) => (first.split(c).length > first.split(best).length ? c : best), ',');
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const COLUMNS = {
  firstName: ['nombre', 'nombres'], lastName: ['apellido', 'apellidos'], documentNumber: ['dni', 'documento', 'numerodedocumento', 'nrodocumento'],
  birthDate: ['fechadenacimiento', 'fechanacimiento', 'nacimiento'], phone: ['telefono', 'celular'], email: ['email', 'mail', 'correo'],
  insuranceName: ['obrasocial', 'prepaga', 'cobertura'], insuranceNumber: ['numerodeafiliado', 'nroafiliado', 'afiliado'],
} as const;
export type Column = keyof typeof COLUMNS;

export function mapHeader(header: string[]) {
  const out: Partial<Record<Column, number>> = {};
  header.forEach((h, i) => { const k = (Object.keys(COLUMNS) as Column[]).find((c) => (COLUMNS[c] as readonly string[]).includes(norm(h))); if (k && out[k] === undefined) out[k] = i; });
  return out;
}

/** dd/mm/aaaa (o con guiones) y aaaa-mm-dd. Devuelve aaaa-mm-dd, '' si está vacío o null si no es una fecha real. */
export function parseDate(v: string): string | null {
  const s = v.trim(); if (!s) return '';
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (!iso && !local) return null;
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : [+local![3], +local![2], +local![1]];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y >= 1900 && date.getTime() <= Date.now() ? date.toISOString().slice(0, 10) : null;
}
