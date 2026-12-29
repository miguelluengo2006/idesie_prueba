/** Plantillas de WhatsApp aprobadas por Meta: qué dicen, qué huecos tienen y cómo se rellenan. Puro, sin red. */
export interface WaTemplate {
  name: string;
  language: string;
  category: string;
  /** Texto con sus huecos ({{1}}, {{nombre}}). Vacío si no se ha podido leer de Meta. */
  body: string;
  footer: string;
  /** Nombre de cada hueco, en orden: «1», «2»… o el que tenga en Meta */
  vars: string[];
  named: boolean;
  buttons: string[];
  /** Botón con enlace variable: su posición y la dirección con el hueco */
  link: { index: number; url: string } | null;
}

const HOLE = /\{\{\s*([\w]+)\s*\}\}/g;
export const holes = (s: string): string[] => [...new Set([...s.matchAll(HOLE)].map((m) => m[1]))];
export const fillTemplate = (t: Pick<WaTemplate, 'body' | 'vars'>, values: string[]): string =>
  t.body.replace(HOLE, (all, k) => values[t.vars.indexOf(k)]?.trim() || all);

/** De la respuesta de Meta a nuestra ficha. null si no está aprobada o lleva algo que el CRM no sabe rellenar (imágenes, códigos…). */
export function parseTemplate(raw: any): WaTemplate | null {
  if (raw?.status !== 'APPROVED' || raw.category === 'AUTHENTICATION' || typeof raw.name !== 'string') return null;
  const parts: any[] = Array.isArray(raw.components) ? raw.components : [];
  const get = (type: string) => parts.find((c) => c?.type === type);
  const header = get('HEADER');
  if (header && (header.format !== 'TEXT' || holes(header.text || '').length)) return null;
  const body = get('BODY')?.text;
  if (typeof body !== 'string') return null;
  if (parts.some((c) => !['HEADER', 'BODY', 'FOOTER', 'BUTTONS'].includes(c?.type))) return null;
  const buttons: any[] = get('BUTTONS')?.buttons || [];
  if (buttons.some((b) => !['QUICK_REPLY', 'URL', 'PHONE_NUMBER'].includes(b?.type))) return null;
  const links = buttons.map((b, index) => ({ index, url: String(b.url || '') })).filter((b) => holes(b.url).length);
  if (links.length > 1) return null;
  const named = raw.parameter_format === 'NAMED';
  const vars = holes(body);
  if (!named) vars.sort((a, b) => Number(a) - Number(b));
  return {
    name: raw.name, language: String(raw.language || 'es'), category: String(raw.category || ''),
    body: header?.text ? `${header.text}\n\n${body}` : body, footer: String(get('FOOTER')?.text || ''),
    vars, named, buttons: buttons.map((b) => String(b.text || '')), link: links[0] ?? null,
  };
}

/** Meta no admite saltos de línea, tabuladores ni muchos espacios seguidos dentro de un hueco. */
export const cleanValue = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 300);

export function templateComponents(t: WaTemplate, values: string[], link: string): unknown[] {
  const out: unknown[] = [];
  if (t.vars.length) out.push({ type: 'body', parameters: t.vars.map((v, i) => ({ type: 'text', ...(t.named ? { parameter_name: v } : {}), text: values[i] })) });
  if (t.link) out.push({ type: 'button', sub_type: 'url', index: String(t.link.index), parameters: [{ type: 'text', text: link }] });
  return out;
}
