'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowUpRight, Send } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';
import { KIND_LABEL, isTemplate, type ChannelId, type OutboxItem } from '@/lib/outbox';
import { cn } from '@/lib/utils';

/** Un mensaje preparado: se elige por dónde, se retoca el texto y sale al pulsar «Enviar». */
export function OutboxComposer({ item, token, onSent, onSkip, children }: { item: OutboxItem; token?: string; onSent: () => void | Promise<void>; onSkip?: () => void | Promise<void>; children?: React.ReactNode }) {
  const id = useId();
  const [channel, setChannel] = useState<ChannelId | undefined>(item.channels[0]?.id);
  const [subject, setSubject] = useState(item.subject);
  const [text, setText] = useState(item.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ch = item.channels.find((c) => c.id === channel);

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
    post({ channel: ch.id, ...(isTemplate(ch.id) ? {} : { text }), ...(ch.id === 'email' ? { subject } : {}) }, onSent);
  };

  if (!ch) return <p className="text-sm text-white/65">No tenemos un teléfono con prefijo ni un email válido para escribirle.</p>;
  return (
    <div className="grid gap-4 text-sm">
      {item.warn && <p className="font-medium text-[var(--danger)]">{item.warn}</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Por dónde">
        {item.channels.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === channel} disabled={busy} onClick={() => setChannel(c.id)} className={cn('min-h-10 px-4 py-2 rounded-full border text-left font-medium cursor-pointer', c.id === channel ? 'bg-[var(--signal)] border-transparent text-[var(--signal-ink)]' : 'border-[var(--portal-line-strong)]')}>{c.label}</button>
        ))}
      </div>
      <p className="text-white/65">{ch.note}</p>
      {ch.id === 'email' && <label className="grid gap-1.5"><span className="font-semibold">Asunto</span><input value={subject} maxLength={200} disabled={busy} onChange={(e) => setSubject(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3" /></label>}
      {!isTemplate(ch.id) && <label htmlFor={id} className="grid gap-1.5"><span className="font-semibold">Mensaje</span><textarea id={id} rows={item.kind === 'quota' || item.kind === 'docs' ? 10 : 5} maxLength={4000} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-[var(--portal-line-strong)] px-3.5 py-3 text-[15px] leading-relaxed resize-y" /></label>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || (!isTemplate(ch.id) && !text.trim())} onClick={send} className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer disabled:opacity-40">
          {busy ? 'Enviando…' : ch.id === 'phone' ? <>Abrir WhatsApp <ArrowUpRight className="w-4 h-4" aria-hidden="true" /></> : <>{isTemplate(ch.id) ? 'Enviar de pago' : 'Enviar'} <Send className="w-4 h-4" aria-hidden="true" /></>}
        </button>
        {onSkip && <button type="button" disabled={busy} onClick={() => post({ skip: true }, onSkip)} className="pn-btn-ghost !h-11 !px-5 !text-[15px]">{item.kind === 'followup' ? 'No insistirle más' : 'No enviar este'}</button>}
        {children}
      </div>
      {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    </div>
  );
}

/** Botón que abre los mensajes que se le pueden mandar a una persona: recordatorio, seguimiento… */
export function LeadMessages({ leadId, token, onSent }: { leadId: string; token?: string; onSent: () => void | Promise<void> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<OutboxItem[] | null>(null);
  const [kind, setKind] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const d = await crm<{ items: OutboxItem[] }>(token, `/api/outbox?lead=${leadId}`);
      setItems(d.items);
      setKind(d.items[0]?.kind || '');
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido cargar los mensajes.'); }
  }, [token, leadId]);
  useEffect(() => { if (open && !items) load(); }, [open, items, load]);
  const item = items?.find((i) => i.kind === kind);

  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setMsg(''); setItems(null); }} className="pn-btn-ghost !h-11"><Send className="w-4 h-4" aria-hidden="true" /> Enviar aviso</button>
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
              <OutboxComposer key={`${item.id}-${item.rev}`} item={item} token={token} onSent={async () => { setMsg(`${KIND_LABEL[item.kind]}: enviado.`); setOpen(false); setItems(null); await onSent(); }} />
            </>
          )}
          {!items && !error && <p className="text-white/65">Cargando…</p>}
          {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
        </div>
      )}
    </div>
  );
}
