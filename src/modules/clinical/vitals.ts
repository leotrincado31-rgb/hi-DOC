/** Signos vitales de una consulta. Se guardan como JSON cifrado en Encounter.vitalsEnc. */
export const VITALS = [
  { key: 'sys', label: 'Presión sistólica', unit: 'mmHg', min: 40, max: 300 },
  { key: 'dia', label: 'Presión diastólica', unit: 'mmHg', min: 20, max: 200 },
  { key: 'hr', label: 'Frecuencia cardíaca', unit: 'lpm', min: 20, max: 300 },
  { key: 'rr', label: 'Frecuencia respiratoria', unit: 'rpm', min: 4, max: 90 },
  { key: 'temp', label: 'Temperatura', unit: '°C', min: 30, max: 45 },
  { key: 'spo2', label: 'Saturación O₂', unit: '%', min: 40, max: 100 },
  { key: 'weight', label: 'Peso', unit: 'kg', min: 0.3, max: 400 },
  { key: 'height', label: 'Talla', unit: 'cm', min: 20, max: 250 },
  { key: 'head', label: 'Perímetro cefálico', unit: 'cm', min: 20, max: 70 },
] as const;
export type VitalKey = (typeof VITALS)[number]['key'];
export type Vitals = Partial<Record<VitalKey, number>>;

/** Devuelve los valores válidos y, aparte, los nombres de los que no lo son. */
export function parseVitals(raw: Partial<Record<VitalKey, string>>) {
  const values: Vitals = {}; const invalid: string[] = [];
  for (const v of VITALS) {
    const s = (raw[v.key] ?? '').trim().replace(',', '.'); if (!s) continue;
    const n = /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
    if (n >= v.min && n <= v.max) values[v.key] = n; else invalid.push(v.label);
  }
  return { values, invalid };
}

export const bmi = (v: Vitals) => (v.weight && v.height && v.height >= 50 ? Math.round((v.weight / (v.height / 100) ** 2) * 10) / 10 : null);
const n = (x: number) => String(x).replace('.', ',');

export function formatVitals(v: Vitals) {
  const out: string[] = [];
  if (v.sys || v.dia) out.push(`TA ${v.sys ?? '—'}/${v.dia ?? '—'} mmHg`);
  for (const f of VITALS) if (f.key !== 'sys' && f.key !== 'dia' && v[f.key] != null) out.push(`${f.label} ${n(v[f.key]!)} ${f.unit}`);
  const i = bmi(v); if (i) out.push(`IMC ${n(i)}`);
  return out.join(' · ');
}
