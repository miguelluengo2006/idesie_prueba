'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowUpRight, Send } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';
import { KIND_LABEL, type ChannelId, type OutboxItem } from '@/lib/outbox';
import { cn } from '@/lib/utils';
import { LIBRARY, libraryByName } from '@/lib/waLibrary';
import { fillTemplate, type WaTemplate } from '@/lib/waTemplates';

const DATA = { name: 'Nombre', interest: 'Qué le interesa', day: 'Día de la llamada', time: 'Hora de la llamada', ask: 'Fecha' } as const;
const dataLabel = (t: WaTemplate, v: string, i: number) => { const k = libraryByName(t.name)?.vars[i]?.key; return k ? DATA[k] : `Dato ${t.named ? v.replace(/_/g, ' ') : i + 1}`; };

/** Un mensaje preparado: se elige por dónde, se retoca el texto y sale al pulsar «Enviar». */
export function OutboxComposer({ item, templates, token, onSent, onSkip, children }: { item: OutboxItem; templates: WaTemplate[]; token?: string; onSent: () => void | Promise<void>; onSkip?: () => void | Promise<void>; children?: React.ReactNode }) {
  const id = useId();
  // Los botones de videollamada o de cambiar la hora solo sirven si tiene una llamada próxima
  const isManage = (t?: WaTemplate) => !!t?.link && /\/llamada\/\{\{/.test(t.link.url);
  const usable = item.template ? templates.filter((t) => (!t.link?.url.includes('meet.google.com') || item.template!.meetCode) && (!isManage(t) || item.template!.manage)) : [];
  const order = item.template?.order ?? (item.template?.suggested ? [item.template.suggested] : []);
  const best = order.map((n) => usable.find((t) => t.name === n)).find(Boolean);
  const label = (t: WaTemplate) => `${libraryByName(t.name)?.label ?? t.name}${usable.some((o) => o !== t && o.name === t.name) ? ` (${t.language})` : ''}`;
  const groups = [
    { title: 'Para este momento', list: usable.filter((t) => order.includes(t.name)) },
    ...[...new Set(LIBRARY.map((t) => t.group))].map((title) => ({ title: title as string, list: usable.filter((t) => !order.includes(t.name) && libraryByName(t.name)?.group === title) })),
    { title: 'Otras', list: usable.filter((t) => !order.includes(t.name) && !libraryByName(t.name)) },
  ].filter((g) => g.list.length);
  const channels = item.channels.filter((c) => c.id !== 'template' || usable.length > 0);
  // Sin plantilla propuesta para este caso, mejor empezar por lo que ya está listo
  const ready = !!best;
  const [channel, setChannel] = useState<ChannelId | undefined>((ready ? channels[0] : channels.find((c) => c.id !== 'template') ?? channels[0])?.id);
  const keyOf = (t: WaTemplate) => `${t.name}|${t.language}`;
  const pickValues = (t?: WaTemplate) => (t?.vars || []).map((_, i) => (item.template?.fills?.[t!.name] ?? item.template?.values)?.[i] || '');
  const linkFor = (t?: WaTemplate) => (t?.link?.url.includes('meet.google.com') && item.template?.meetCode) || (isManage(t) && item.template?.manage) || '';
  const first = best ?? usable[0];
  const [tplKey, setTplKey] = useState(first ? keyOf(first) : '');
  const tpl = usable.find((t) => keyOf(t) === tplKey);
  const [values, setValues] = useState(() => pickValues(first));
  const [link, setLink] = useState(() => linkFor(first));
  const [subject, setSubject] = useState(item.subject);
  const [text, setText] = useState(item.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ch = channels.find((c) => c.id === channel);
  const byTemplate = ch?.id === 'template';
  const complete = byTemplate ? !!tpl && values.every((v) => v.trim()) && (!tpl.link || !!link.trim()) : !!text.trim();

  const post = async (body: Record<string, unknown>, then: () => void | Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await crm(token, '/api/outbox', { method: 'POST', body: { id: item.id, rev: item.rev, ...body } });
      await then();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se ha podido enviar.'); }
    finally { setBusy(false); }
  };
  const send = () => {
    if (!ch) return;
    // La ventana se abre en el propio clic: después el navegador la bloquea
    if (ch.id === 'phone') window.open(`${item.waUrl}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    post({ channel: ch.id, ...(byTemplate ? { template: { name: tpl!.name, language: tpl!.language, values, link } } : { text }), ...(ch.id === 'email' ? { subject } : {}) }, onSent);
  };

  if (!ch) return <p className="text-sm text-white/65">No tenemos un teléfono con prefijo ni un email válido para escribirle.</p>;
  return (
    <div className="grid gap-4 text-sm">
      {item.warn && <p className="font-medium text-[var(--danger)]">{item.warn}</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Por dónde">
        {channels.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === channel} disabled={busy} onClick={() => setChannel(c.id)} className={cn('min-h-10 px-4 py-2 rounded-full border text-left font-medium cursor-pointer', c.id === channel ? 'bg-[var(--signal)] border-transparent text-[var(--signal-ink)]' : 'border-[var(--portal-line-strong)]')}>{c.label}</button>
        ))}
      </div>
      <p className="text-white/65">{ch.note}</p>
      {ch.id === 'email' && <label className="grid gap-1.5"><span className="font-semibold">Asunto</span><input value={subject} maxLength={200} disabled={busy} onChange={(e) => setSubject(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3" /></label>}
      {byTemplate && (
        <>
          <label className="grid gap-1.5"><span className="font-semibold">Plantilla</span>
            <select value={tplKey} disabled={busy} onChange={(e) => { const t = usable.find((x) => keyOf(x) === e.target.value); setTplKey(e.target.value); setValues(pickValues(t)); setLink(linkFor(t)); }} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3">
              {groups.map((g) => <optgroup key={g.title} label={g.title}>{g.list.map((t) => <option key={keyOf(t)} value={keyOf(t)}>{label(t)}</option>)}</optgroup>)}
            </select>
          </label>
          {tpl && (
            <>
              <div className="rounded-2xl bg-[var(--portal-surface-3)] px-5 py-4" aria-live="polite">
                {tpl.body ? <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{fillTemplate(tpl, values)}</p> : <p>No podemos leer el texto de esta plantilla en Meta. Sale el que te aprobaron, con los datos de abajo.</p>}
                {tpl.footer && <p className="mt-2 text-white/65">{tpl.footer}</p>}
                {tpl.buttons.length > 0 && <p className="mt-3 font-medium text-[var(--signal)]">{tpl.buttons.join(' · ')}</p>}
              </div>
              {(tpl.vars.length > 0 || tpl.link) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {tpl.vars.map((v, i) => <label key={`${tplKey}-${v}`} className="grid gap-1.5"><span className="font-semibold">{dataLabel(tpl, v, i)}</span><input value={values[i] || ''} maxLength={300} disabled={busy} onChange={(e) => setValues(values.map((x, j) => (j === i ? e.target.value : x)))} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3" /></label>)}
                  {tpl.link && !linkFor(tpl) && <label className="grid gap-1.5"><span className="font-semibold">Final del enlace del botón</span><input value={link} maxLength={300} disabled={busy} onChange={(e) => setLink(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3" /></label>}
                </div>
              )}
            </>
          )}
        </>
      )}
      {!byTemplate && <label htmlFor={id} className="grid gap-1.5"><span className="font-semibold">Mensaje</span><textarea id={id} rows={item.kind === 'quota' || item.kind === 'docs' ? 10 : 5} maxLength={4000} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-[var(--portal-line-strong)] px-3.5 py-3 text-[15px] leading-relaxed resize-y" /></label>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !complete} onClick={send} className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer disabled:opacity-40">
          {busy ? 'Enviando…' : ch.id === 'phone' ? <>Abrir WhatsApp <ArrowUpRight className="w-4 h-4" aria-hidden="true" /></> : <>{byTemplate ? 'Enviar plantilla' : 'Enviar'} <Send className="w-4 h-4" aria-hidden="true" /></>}
        </button>
        {onSkip && <button type="button" disabled={busy} onClick={() => post({ skip: true }, onSkip)} className="pn-btn-ghost !h-11 !px-5 !text-[15px]">{item.kind === 'followup' ? 'No insistirle más' : 'No enviar este'}</button>}
        {children}
      </div>
      {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    </div>
  );
}

/** Botón que abre los mensajes que se le pueden mandar a una persona: recordatorio, seguimiento… */
export function LeadMessages({ leadId, token, onSent, label = 'Enviar aviso', primary = false }: { leadId: string; token?: string; onSent: () => void | Promise<void>; label?: string; primary?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<OutboxItem[] | null>(null);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [kind, setKind] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const d = await crm<{ items: OutboxItem[]; templates?: WaTemplate[] }>(token, `/api/outbox?lead=${leadId}`);
      setItems(d.items);
      setTemplates(d.templates || []);
      setKind(d.items[0]?.kind || '');
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido cargar los mensajes.'); }
  }, [token, leadId]);
  useEffect(() => { if (open && !items) load(); }, [open, items, load]);
  const item = items?.find((i) => i.kind === kind);

  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setMsg(''); setItems(null); }} className={primary && !open ? 'inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer' : 'pn-btn-ghost !h-11'}>{open ? 'Cerrar' : <><Send className="w-4 h-4" aria-hidden="true" /> {label}</>}</button>
      <p role="status" className="text-sm font-medium empty:hidden mt-3">{msg}</p>
      {open && (
        <div id={id} className="mt-4 grid gap-4 text-sm">
          {items && item && (
            <>
              <label className="grid gap-1.5"><span className="font-semibold">Qué le mandas</span>
                <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-11 w-full sm:w-fit rounded-xl border border-[var(--portal-line-strong)] px-3">
                  {items.map((i) => <option key={i.kind} value={i.kind}>{KIND_LABEL[i.kind]}</option>)}
                </select>
              </label>
              <OutboxComposer key={`${item.id}-${item.rev}`} item={item} templates={templates} token={token} onSent={async () => { setMsg(`${KIND_LABEL[item.kind]}: enviado.`); setOpen(false); setItems(null); await onSent(); }} />
            </>
          )}
          {!items && !error && <p className="text-white/65">Cargando…</p>}
          {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
        </div>
      )}
    </div>
  );
}
