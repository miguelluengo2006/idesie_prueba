import { gisella } from '@/lib/gisellaSettings';
import { templateName } from '@/lib/setter/engine';
import { parseTemplate, templateComponents, type WaTemplate } from '@/lib/waTemplates';
import { GRAPH, send, whatsappConfigured } from '@/lib/whatsappCloud';

export interface TemplateList {
  templates: WaTemplate[];
  /** Por qué no se han podido leer de Meta. Con error, la lista trae solo las que hay puestas en los ajustes, sin su texto. */
  error: string | null;
}

const get = async (path: string) => {
  const res = await fetch(`${GRAPH}/${path}`, { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN!.trim()}` }, signal: AbortSignal.timeout(8000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return data;
};

/** Cuenta de WhatsApp Business: la de los ajustes o la que dice el propio token. */
async function accountId(): Promise<string> {
  const own = gisella().wabaId || process.env.WHATSAPP_WABA_ID?.trim();
  if (own) return own;
  const { data } = await get(`debug_token?input_token=${encodeURIComponent(process.env.WHATSAPP_TOKEN!.trim())}`);
  const scopes: any[] = data?.granular_scopes || [];
  const id = scopes.filter((s) => String(s?.scope).startsWith('whatsapp_business')).flatMap((s) => s.target_ids || [])[0];
  if (!id) throw new Error('falta el identificador de la cuenta de WhatsApp Business');
  return String(id);
}

/** Las que hay puestas en los ajustes, con los huecos que esperan. Sirven si Meta no deja leer la lista. */
function configured(): WaTemplate[] {
  const c = gisella();
  const make = (name: string, vars: number, meet = false): WaTemplate[] =>
    name ? [{ name, language: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'es', category: '', body: '', footer: '', vars: Array.from({ length: vars }, (_, i) => String(i + 1)), named: false, buttons: [], link: meet ? { index: 0, url: 'https://meet.google.com/{{1}}' } : null }] : [];
  return [
    ...make(templateName(c.templateReminder, process.env.WHATSAPP_TEMPLATE_REMINDER), 3),
    ...make(templateName(c.templateReminderMeet, process.env.WHATSAPP_TEMPLATE_REMINDER_MEET), 3, true),
    ...make(templateName(c.templateFollowup, process.env.WHATSAPP_TEMPLATE_FOLLOWUP), 1),
    ...make(templateName(c.templateFirst, process.env.WHATSAPP_TEMPLATE_FIRST), 2),
    ...make(c.templateMissed, 1),
  ];
}

let cache: { key: string; at: number; list: TemplateList } | null = null;
export const forgetTemplates = () => { cache = null; };

/** Plantillas aprobadas, leídas de Meta (se recuerdan 5 minutos). */
export async function loadTemplates(now = Date.now()): Promise<TemplateList> {
  if (!whatsappConfigured()) return { templates: [], error: 'WhatsApp no está conectado' };
  const key = gisella().wabaId;
  if (cache && cache.key === key && now - cache.at < 300000) return cache.list;
  try {
    const { data } = await get(`${await accountId()}/message_templates?fields=name,status,category,language,parameter_format,components&limit=200`);
    const templates = ((data || []) as unknown[]).map(parseTemplate).filter((t): t is WaTemplate => !!t).sort((a, b) => a.name.localeCompare(b.name));
    cache = { key, at: now, list: { templates, error: null } };
    return cache.list;
  } catch (e) {
    const error = e instanceof Error ? e.message : 'error de red';
    console.error('Plantillas de WhatsApp:', error);
    return { templates: configured(), error };
  }
}

/** Envía una plantilla elegida por una persona del equipo. */
export const sendChosenTemplate = (to: string, t: WaTemplate, values: string[], link: string) => {
  const components = templateComponents(t, values, link);
  return send({ to, type: 'template', template: { name: t.name, language: { code: t.language }, ...(components.length ? { components } : {}) } });
};
