import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';

export const DOC_LABEL: Record<string, string> = {
  CERTIFICATE: 'Certificado médico', REST_CERTIFICATE: 'Certificado de reposo', ATTENDANCE: 'Constancia de atención', STUDY_ORDER: 'Solicitud de estudios',
  REFERRAL: 'Derivación', REPORT: 'Informe médico', SUMMARY: 'Resumen de historia clínica', PRESCRIPTION: 'Receta',
};
// Helvetica estándar usa WinAnsi: se reemplazan caracteres fuera de rango para no romper la generación.
const clean = (s: string) => s.replace(/[^\x09\x0A\x20-\x7E -ÿ€]/g, '?');

export type PdfInput = {
  title: string; doctorName: string; license: string; specialty?: string; patientName: string; patientDoc?: string | null;
  issuedAt: Date; sections: [string, string][]; verifyUrl?: string; verifyCode?: string; footerNote?: string;
};
const BLUE = rgb(0.043, 0.165, 0.357), GRAY = rgb(0.4, 0.45, 0.52);

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const out: string[] = [];
  for (const para of clean(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) {
      const t = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(t, size) > max && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

export async function renderPdf(i: PdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(clean(i.title)); pdf.setProducer('HI DOC!'); pdf.setCreator('HI DOC!');
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 50;
  let page = pdf.addPage([W, H]); let y = H - M;
  const header = () => {
    page.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: BLUE });
    page.drawText('HI DOC!', { x: M, y: H - 45, size: 22, font: bold, color: rgb(1, 1, 1) });
    page.drawText(clean(i.doctorName), { x: W - M - bold.widthOfTextAtSize(clean(i.doctorName), 11), y: H - 38, size: 11, font: bold, color: rgb(1, 1, 1) });
    const sub = clean(`Mat. ${i.license}${i.specialty ? ' · ' + i.specialty : ''}`);
    page.drawText(sub, { x: W - M - font.widthOfTextAtSize(sub, 9), y: H - 53, size: 9, font, color: rgb(0.85, 0.92, 1) });
    y = H - 100;
  };
  header();
  page.drawText(clean(i.title).toUpperCase(), { x: M, y, size: 15, font: bold, color: BLUE }); y -= 26;
  const meta = clean(`Paciente: ${i.patientName}${i.patientDoc ? ` · Doc.: ${i.patientDoc}` : ''}`);
  page.drawText(meta, { x: M, y, size: 10, font, color: rgb(0.1, 0.1, 0.15) }); y -= 14;
  page.drawText(`Fecha: ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(i.issuedAt)}`, { x: M, y, size: 10, font }); y -= 28;
  for (const [label, text] of i.sections) {
    if (!text.trim()) continue;
    const lines = wrap(text, font, 11, W - 2 * M);
    if (y - 20 - lines.length * 15 < 110) { page = pdf.addPage([W, H]); header(); }
    page.drawText(clean(label), { x: M, y, size: 9, font: bold, color: GRAY }); y -= 15;
    for (const l of lines) { if (y < 110) { page = pdf.addPage([W, H]); header(); } page.drawText(l, { x: M, y, size: 11, font }); y -= 15; }
    y -= 10;
  }
  // Pie en todas las páginas
  pdf.getPages().forEach((p, idx) => {
    p.drawLine({ start: { x: M, y: 85 }, end: { x: W - M, y: 85 }, thickness: 0.5, color: GRAY });
    p.drawText('Firma y sello del profesional', { x: M, y: 70, size: 8, font, color: GRAY });
    const foot = [i.verifyCode && `Código de validación: ${i.verifyCode}`, i.verifyUrl].filter(Boolean).join('  ·  ');
    if (foot) p.drawText(clean(foot), { x: M, y: 50, size: 8, font, color: GRAY });
    p.drawText(clean(i.footerNote ?? 'Documento generado en HI DOC!. Firma digital certificada: no integrada aún.'), { x: M, y: 38, size: 7, font, color: GRAY });
    p.drawText(`${idx + 1}/${pdf.getPageCount()}`, { x: W - M - 20, y: 38, size: 8, font, color: GRAY });
  });
  return pdf.save();
}
