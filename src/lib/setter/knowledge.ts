/**
 * Lo que el setter sabe de IDESIE: solo datos que ya publica la web (másteres, precios, requisitos, preguntas
 * frecuentes). Si algo no está aquí, el setter no lo afirma y lo deja para la llamada con admisiones.
 */
import { CONTACT } from '@/lib/bim';
import { FACTS } from '@/lib/content';
import { MASTERS } from '@/lib/masters';
import { SEED_PRODUCTS, priceLabel, reservationLabel } from '@/lib/shop';

/** El usuario no quiere que se dé la cifra de lo que se cobra en las prácticas: se quita de todo lo que lee el setter. */
const PAY_FIGURES = /ingresos aproximados|n[oó]mina|€ al mes|€\/mes|11\.000|brutos/i;

const PRODUCT_OF: Record<string, string> = { mbim: 'master-bim-full-time', mbbe: 'master-bim-building-engineering', 'mbim-online': 'master-bim-online' };

export function setterKnowledge(): string {
  const lines: string[] = [
    `IDESIE Business & Technology School: escuela de formación BIM en Madrid desde ${FACTS.founded}, ${FACTS.students} alumnos formados.`,
    `Dirección: ${CONTACT.address}. Email: ${CONTACT.email}.`,
    '',
  ];
  for (const m of Object.values(MASTERS)) {
    const p = SEED_PRODUCTS.find((x) => x.slug === PRODUCT_OF[m.slug]);
    const price = p ? (p.priceEur === null ? 'precio a consultar con admisiones' : `${priceLabel(p.priceEur)} IVA incluido${reservationLabel(p) ? `; la plaza se reserva con ${reservationLabel(p)}` : ''}`) : 'precio a consultar con admisiones';
    lines.push(`## ${m.name} (${m.code}) · ${m.mode}`);
    lines.push(m.lead);
    if (p?.duration) lines.push(`Duración: ${p.duration}.`);
    lines.push(`Precio: ${price}.`);
    if (p?.certification) lines.push(`Titulación: ${p.certification}.`);
    const facts = m.facts.filter((f) => !PAY_FIGURES.test(`${f.label} ${f.value}`));
    if (facts.length) lines.push(`Datos: ${facts.map((f) => `${f.label}: ${f.value}`).join(' · ')}.`);
    if (m.requirements.length) lines.push(`Requisitos: ${m.requirements.join(' · ')}.`);
    for (const f of m.faqs) if (!PAY_FIGURES.test(`${f.q} ${f.a}`)) lines.push(`P: ${f.q}\nR: ${f.a}`);
    lines.push('');
  }
  return lines.join('\n');
}
