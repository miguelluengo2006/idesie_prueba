import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { EnrolForm } from '@/lib/enrolForm';
import type { ProgramId } from '@/lib/students';

type Box = [number, number, number, number];
const INK = rgb(0.04, 0.12, 0.27);
/** El hueco de cada respuesta en el PDF de IDESIE (en puntos, desde abajo a la izquierda). Son los mismos en todos los másteres. */
const PERSONAL_BOX: Partial<Record<keyof EnrolForm, Box>> = {
  firstName: [220, 655, 662, 688], lastName: [819, 665, 1214, 697], address: [224, 584, 663, 620], city: [974, 584, 1216, 620], email: [199, 512, 661, 544],
  idNumber: [291, 442, 662, 473], nationality: [855, 443, 1214, 477], birthPlace: [343, 357, 660, 390], birthDate: [928, 356, 1216, 390], phone: [262, 285, 661, 316], mobile: [818, 285, 1213, 319],
};
const STUDY_Y = [[476, 539], [410, 475], [342, 409]];
const LANG_Y = [[531, 597], [467, 530], [400, 466]];

/** Helvetica no tiene todas las letras: se cambia por la más parecida antes que perder el nombre. */
function safe(font: PDFFont, s: string): string {
  const ok = (c: string) => { try { font.encodeText(c); return true; } catch { return false; } };
  const alike: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i', ħ: 'h' };
  return [...s].map((c) => (c === '\n' || ok(c) ? c : [...(alike[c] ?? c.normalize('NFD'))].filter(ok).join(''))).join('');
}
function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) out.push(line);
      while (font.widthOfTextAtSize(word, size) > width) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}
/** Escribe dentro del hueco con la letra más grande que quepa. */
function put(page: PDFPage, font: PDFFont, value: string, [x1, y1, x2, y2]: Box, { max = 18, top = false } = {}) {
  const text = safe(font, value);
  if (!text.trim()) return;
  const pad = 8;
  const w = x2 - x1 - pad * 2;
  let size = max;
  let lines = wrap(font, text, size, w);
  while (size > 6 && lines.length * size * 1.25 > y2 - y1 - (top ? pad * 2 : 2)) lines = wrap(font, text, (size -= 0.5), w);
  const h = lines.length * size * 1.25;
  let y = (top ? y2 - pad : (y1 + y2) / 2 + h / 2) - size * 0.98;
  for (const l of lines) { page.drawText(l, { x: x1 + pad, y, size, font, color: INK }); y -= size * 1.25; }
}

const dayText = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** El PDF de inscripción de IDESIE con las respuestas puestas en su sitio. */
export async function enrolPdf(f: EnrolForm, program: ProgramId, signedAt: Date): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await readFile(path.join(process.cwd(), 'assets/inscripcion', program === 'mbbe' ? 'mbbe.pdf' : 'mbim.pdf')));
  const [font, bold, script] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold), doc.embedFont(StandardFonts.TimesRomanItalic)]);
  const p = doc.getPages();
  // La portada del MBBE no trae el nombre del máster; la del MBIM vale también para el online y se indica
  if (program === 'mbbe') put(p[0], bold, 'MÁSTER BIM &\nBUILDING ENGINEERING', [700, 520, 1400, 720], { max: 50 });
  if (program === 'mbim-online') p[0].drawText('Modalidad online', { x: 720, y: 262, size: 24, font, color: rgb(0, 0, 0) });
  for (const [k, box] of Object.entries(PERSONAL_BOX)) put(p[2], font, k === 'birthDate' ? dayText(f.birthDate) : String(f[k as keyof EnrolForm]), box as Box);
  f.studies.forEach((s, i) => {
    const [a, b] = STUDY_Y[i];
    put(p[3], font, s.institution, [119, a, 610, b]); put(p[3], font, s.title, [610, a, 957, b]);
    put(p[3], font, s.year, [956, a, 1179, b]); put(p[3], font, s.grade, [1178, a, 1341, b]);
  });
  put(p[3], font, f.extra, [116, 89, 1344, 234], { top: true });
  f.languages.forEach((l, i) => {
    const [a, b] = LANG_Y[i];
    put(p[4], font, l.language, [99, a, 283, b]); put(p[4], font, l.spoken, [284, a, 467, b]); put(p[4], font, l.written, [466, a, 656, b]);
  });
  put(p[4], font, f.languageCert, [721, 400, 1299, 606], { top: true });
  put(p[4], font, f.languageUse, [97, 136, 1231, 245], { top: true });
  put(p[5], font, f.experience, [81, 153, 1360, 618], { top: true });
  const at = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(signedAt);
  const stamp = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Madrid' }).format(signedAt);
  put(p[6], script, f.signature, [484, 412, 957, 487], { max: 34 });
  put(p[6], font, `Firmado en el espacio de alumno de idesie.com el ${stamp} (hora de Madrid)`, [484, 384, 957, 410], { max: 11 });
  put(p[6], font, `${f.place}, ${at}`, [431, 291, 1008, 330]);
  doc.setTitle(`Solicitud de inscripción de ${safe(font, `${f.firstName} ${f.lastName}`)}`);
  doc.setModificationDate(signedAt);
  return doc.save();
}
