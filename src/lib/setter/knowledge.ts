/**
 * Lo que el setter sabe de IDESIE: solo datos que ya publica la web (másteres, requisitos, preguntas
 * frecuentes). Si algo no está aquí, el setter no lo afirma y lo deja para la llamada con admisiones.
 */
import { CONTACT } from '@/lib/bim';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import { FACTS } from '@/lib/content';
import { MASTERS } from '@/lib/masters';
import { SEED_PRODUCTS } from '@/lib/shop';
import { AI_BLOCKS, CATALOG } from '@/lib/landingCatalog';
import { COMPARE } from '@/lib/enroll';

/** El usuario no quiere que se dé la cifra de lo que se cobra en las prácticas: se quita de todo lo que lee el setter. */
const PAY_FIGURES = /ingresos aproximados|n[oó]mina|€ al mes|€\/mes|11\.000|brutos/i;
/** Tampoco habla de precios, reservas, financiación ni becas: eso lo cuenta admisiones en la llamada. */
const MONEY = /€|\bprecio|\bcoste|\bcuesta|euros|financiaci|\bbecas?\b|descuento|\breserva(r)? (de )?plaza|\bpagar?\b/i;
const hidden = (text: string) => PAY_FIGURES.test(text) || MONEY.test(text);

const PRODUCT_OF: Record<string, string> = { mbim: 'master-bim-full-time', mbbe: 'master-bim-building-engineering', 'mbim-online': 'master-bim-online' };

export function setterKnowledge(): string {
  const lines: string[] = [
    `IDESIE Business & Technology School: escuela de formación BIM en Madrid desde ${FACTS.founded}, ${FACTS.students} alumnos formados.`,
    `Dirección: ${CONTACT.address}. Email: ${CONTACT.email}.`,
    '',
  ];
  for (const m of Object.values(MASTERS)) {
    const p = SEED_PRODUCTS.find((x) => x.slug === PRODUCT_OF[m.slug]);
    lines.push(`## ${m.name} (${m.code}) · ${m.mode}`);
    if (m.slug === 'mbim-online' && !ONLINE_OPEN) lines.push('TODAVÍA NO ESTÁ ABIERTO: no se puede comprar ni pedir plaza. Hay lista de espera. Lo que sigue es cómo será.');
    lines.push(m.lead);
    if (p?.duration) lines.push(`Duración: ${p.duration}.`);
    if (p?.certification) lines.push(`Titulación: ${p.certification}.`);
    const facts = m.facts.filter((f) => !hidden(`${f.label} ${f.value}`));
    if (facts.length) lines.push(`Datos: ${facts.map((f) => `${f.label}: ${f.value}`).join(' · ')}.`);
    if (m.requirements.length) lines.push(`Requisitos: ${m.requirements.join(' · ')}.`);
    for (const f of m.faqs) if (!hidden(`${f.q} ${f.a}`)) lines.push(`P: ${f.q}\nR: ${f.a}`);
    const c = m.slug === 'mbim' ? CATALOG.presencial : m.slug === 'mbim-online' ? CATALOG.online : null;
    if (c) {
      lines.push(`Temario (${c.floors.length} módulos):`);
      for (const f of c.floors) lines.push(`- ${f.title}: ${f.points.join('; ')}.${f.ai ? ` Con IA: ${f.ai}` : ''}`);
      if (m.slug === 'mbim') lines.push(`Módulo de IA, 8 sesiones de 4,5 h: ${AI_BLOCKS.map((b) => `${b.title} (${b.sessions}): ${b.points.join('; ')}`).join(' · ')}.`);
      lines.push(`Calendario: ${c.timeline.spans.map((x) => `${x.when}, ${x.title.toLowerCase()}: ${x.text}`).join(' ')} ${c.timeline.after}`);
      lines.push(`Herramientas: ${c.tools.map((t) => `${t.group}: ${t.items.join(', ')}`).join(' · ')}.`);
    }
    lines.push('');
  }
  lines.push('## Máster BIM: diferencias entre presencial y online', ...COMPARE.map((r) => `- ${r.label}: presencial, ${r.presencial}; online, ${r.online}.`));
  return lines.join('\n');
}
