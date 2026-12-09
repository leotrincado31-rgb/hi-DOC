const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Seudonimiza texto ANTES de enviarlo a un proveedor externo: nombres del paciente (con o sin acentos), documentos, teléfonos, emails y URLs.
 * No es anonimización perfecta (el texto libre puede contener otros identificadores): por eso el proveedor se elige con contrato de
 * tratamiento de datos y el consentimiento lo informa.
 */
export function deidentify(text: string, names: string[]): string {
  let out = text.normalize('NFC')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '[URL]')
    .replace(/\b\d{1,2}\.?\d{3}\.?\d{3}\b/g, '[DOC]')
    .replace(/(?:\+?\d[\s.-]?){8,}/g, '[TEL]');
  for (const tok of names.flatMap((n) => n.split(/\s+/)).filter((t) => t.length >= 3)) {
    const flat = strip(out);
    if (flat.length !== out.length) continue; // caracteres compuestos raros: no se arriesga desalinear
    const re = new RegExp(`(?<![A-Za-z])${esc(strip(tok))}(?![A-Za-z])`, 'gi');
    const hits = [...flat.matchAll(re)].reverse();
    for (const m of hits) out = out.slice(0, m.index) + '[PACIENTE]' + out.slice(m.index! + m[0].length);
  }
  return out;
}
