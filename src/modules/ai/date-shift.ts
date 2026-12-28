import { randomInt } from 'node:crypto';
import { deidentify } from './deidentify';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const M = `(${MONTHS.join('|')}|setiembre)`;
const month = (s: string) => (s.toLowerCase() === 'setiembre' ? 8 : MONTHS.indexOf(s.toLowerCase()));
const RE = new RegExp([
  String.raw`\b(\d{4})-(\d{2})-(\d{2})\b`,
  String.raw`\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b`,
  String.raw`\b(\d{1,2}) de ${M} (?:de |del )?(\d{4})\b`,
  String.raw`\b${M} (?:de |del )?(\d{4})\b`,
].join('|'), 'gi');
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Marca sin dígitos: evita que la desidentificación confunda una fecha con un teléfono o documento. */
const mark = (i: number) => `⟦${i.toString().split('').map((c) => String.fromCharCode(97 + Number(c))).join('')}⟧`;

/**
 * Corre TODAS las fechas del texto la misma cantidad de días antes de enviarlo a la IA (conserva la distancia entre eventos) y las
 * devuelve a su valor real al volver. Sirve además como control anti-invención: una fecha que no salió de la historia no se puede restaurar.
 */
export class DateShifter {
  private back = new Map<string, string>();
  constructor(private days = -randomInt(40, 400)) {}

  private shift(d: Date, original: string, exact: boolean) {
    const k = iso(new Date(d.getTime() + this.days * 86_400_000));
    if (exact || !this.back.has(k)) this.back.set(k, original);
    return k;
  }
  date(d: Date, label: string) { return this.shift(d, label, true); }

  /** Desidentifica y corre fechas. */
  hide(text: string, names: string[]): string {
    const out: string[] = [];
    const marked = text.replace(RE, (m, y1, mo1, d1, d2, mo2, y2, d3, mo3, y3, mo4, y4) => {
      let y: number, mo: number, d: number, exact = true;
      if (y1) [y, mo, d] = [+y1, +mo1 - 1, +d1];
      else if (d2) [y, mo, d] = [y2.length === 2 ? (+y2 > 50 ? 1900 : 2000) + +y2 : +y2, +mo2 - 1, +d2];
      else if (d3) [y, mo, d] = [+y3, month(mo3), +d3];
      else { [y, mo, d] = [+y4, month(mo4), 15]; exact = false; }
      const dt = new Date(Date.UTC(y, mo, d));
      if (dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return m; // no es una fecha válida (p. ej. 45/90)
      out.push(this.shift(dt, m, exact)); return mark(out.length - 1);
    });
    let safe = deidentify(marked, names);
    out.forEach((s, i) => { safe = safe.replace(mark(i), () => s); });
    return safe;
  }
  /** Restaura las fechas reales. Devuelve null si el texto menciona una fecha que no estaba en la historia. */
  restore(text: string): string | null {
    let ok = true;
    const r = text.replace(RE, (m) => { const o = this.back.get(m); if (!o) ok = false; return o ?? m; });
    return ok ? r : null;
  }
}
