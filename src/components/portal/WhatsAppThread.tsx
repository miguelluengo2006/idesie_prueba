'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, Bot, Check, CheckCheck, Loader2, Paperclip, PauseCircle, Send, Sparkles, UserRound } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';
import { LeadMessages } from '@/components/portal/OutboxComposer';
import { CONTACT } from '@/lib/bim';
import { TZ, readMessage, tokens, windowEnd } from '@/lib/chatView';
import { WA_API, gisellaChats } from '@/lib/conversation';
import { SITE_URL } from '@/lib/seo';
import { cn } from '@/lib/utils';

interface Msg {
  id: string;
  direction: 'in' | 'out';
  author: 'lead' | 'ai' | 'human' | 'system';
  body: string;
  status?: string | null;
  created_at: string;
}

type Mode = 'ai' | 'human' | 'off';

const AUTHOR: Record<Msg['author'], string> = { lead: '', ai: 'Gisella', human: 'Equipo', system: 'Envío automático' };
const modes = (chat: boolean): { id: Mode; label: string; hint: string; icon: typeof Bot }[] => [
  ...(chat ? [{ id: 'ai' as const, label: 'Gisella', hint: 'Contesta ella sola', icon: Bot }] : []),
  { id: 'human', label: chat ? 'Yo' : 'Activa', hint: chat ? 'Contestas tú. Gisella no escribe' : 'Contesta el equipo', icon: UserRound },
  { id: 'off', label: 'Pausa', hint: 'Nadie le escribe', icon: PauseCircle },
];
/** Lo que más se repite, para no buscarlo ni teclearlo */
const QUICK = [
  { label: 'Enlace para reservar llamada', text: `Aquí puedes elegir el día y la hora de tu llamada con admisiones: ${CONTACT.bookingUrl}` },
  { label: 'Programa del presencial', text: `Aquí tienes el programa completo del Máster BIM presencial: ${SITE_URL}/landing?modalidad=presencial#temario` },
  { label: 'Portal del alumno', text: `Entra en tu espacio de alumno con tu email. Ahí rellenas la solicitud y subes los documentos: ${SITE_URL}/alumnos?entrar=1` },
];

const time = (at: string | number) => new Intl.DateTimeFormat('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(at));
const dayKey = (at: string | number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
function dayLabel(at: string | number): string {
  const k = dayKey(at);
  if (k === dayKey(Date.now())) return 'Hoy';
  if (k === dayKey(Date.now() - 86400000)) return 'Ayer';
  if (k === dayKey(Date.now() + 86400000)) return 'Mañana';
  return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(at));
}

// Lo que se deja a medias se conserva al cambiar de conversación o recargar
const draftKey = (id: string) => `wa-borrador-${id}`;
const savedDraft = (id: string) => { try { return sessionStorage.getItem(draftKey(id)) || ''; } catch { return ''; } };
const keepDraft = (id: string, v: string) => { try { if (v) sessionStorage.setItem(draftKey(id), v); else sessionStorage.removeItem(draftKey(id)); } catch { /* sin almacenamiento */ } };

function Ticks({ status }: { status?: string | null }) {
  if (status === 'read') return <><CheckCheck className="w-4 h-4 pn-read" aria-hidden="true" /><span>Leído</span></>;
  if (status === 'delivered') return <><CheckCheck className="w-4 h-4" aria-hidden="true" /><span className="sr-only">Entregado</span></>;
  return status === 'sent' ? <><Check className="w-4 h-4" aria-hidden="true" /><span className="sr-only">Enviado</span></> : null;
}

function Body({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap break-words">
      {tokens(text).map((x, i) => x.t === 'link' ? <a key={i} href={x.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 break-all">{x.v}</a> : x.t === 'bold' ? <strong key={i}>{x.v}</strong> : x.v)}
    </span>
  );
}

/**
 * La conversación de WhatsApp de un lead: lo que dice la persona, lo que contesta Gisella y lo que escribe el equipo.
 * Se escribe desde aquí con el número de admisiones: texto libre en las 24 horas siguientes a su último mensaje y, después, plantillas.
 * `fill` la estira a todo el alto disponible (página de chats); sin él, se usa dentro de la ficha del lead.
 */
export default function WhatsAppThread({ leadId, token, onChange, fill = false, showModes = true }: { leadId: string; token?: string; onChange?: () => void; fill?: boolean; showModes?: boolean }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [mode, setMode] = useState<Mode>(gisellaChats() ? 'ai' : 'human');
  const [chat, setChat] = useState(gisellaChats());
  const [lastIn, setLastIn] = useState<string | null>(null);
  const [doneAt, setDoneAt] = useState<string | null>(null);
  const [setterOn, setSetterOn] = useState(true);
  const [loading, setLoading] = useState(true);
  const [draft, setDraftState] = useState(() => savedDraft(leadId));
  const [busy, setBusy] = useState<'' | 'send' | 'draft'>('');
  const [error, setError] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const atEnd = useRef(true);
  const count = useRef(-1);
  const changed = useRef(onChange);
  changed.current = onChange;

  const setDraft = useCallback((v: string) => { setDraftState(v); keepDraft(leadId, v); }, [leadId]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const d = await crm<{ messages?: Msg[]; chat?: boolean; mode?: Mode; lastInboundAt?: string | null; doneAt?: string | null; setterOn?: boolean }>(token, `/api/leads/${leadId}/whatsapp`);
      const next = d.messages || [];
      setMessages(next);
      setChat(!!d.chat);
      setMode(!d.chat && d.mode !== 'off' ? 'human' : d.mode || 'ai');
      setLastIn(d.lastInboundAt ?? null);
      setDoneAt(d.doneAt ?? null);
      setSetterOn(!!d.setterOn);
      // Ha llegado algo mientras está abierta: que la lista también se entere
      if (count.current >= 0 && next.length !== count.current) changed.current?.();
      count.current = next.length;
    } catch (e) {
      if (count.current < 0) setError(e instanceof Error ? e.message : 'No se ha podido cargar la conversación.');
    } finally { setLoading(false); }
  }, [leadId, token]);

  useEffect(() => {
    load();
    const tick = () => { if (!document.hidden) load(); };
    const t = setInterval(tick, 10000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [load]);

  const toEnd = () => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; atEnd.current = true; setUnseen(false); };
  // Solo baja sola si ya estabas abajo: quien relee algo antiguo no pierde el sitio
  useLayoutEffect(() => { if (atEnd.current) toEnd(); else setUnseen(true); }, [messages.length, loading]);

  // La caja crece con el texto
  useLayoutEffect(() => { const el = boxRef.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(180, el.scrollHeight + 2)}px`; } });

  const changeMode = async (m: Mode) => {
    if (m === mode) return;
    const prev = mode;
    setMode(m);
    setError(null);
    try { await crm(token, `/api/leads/${leadId}`, { method: 'PATCH', body: { setter_mode: m } }); onChange?.(); }
    catch { setMode(prev); setError('No se ha podido cambiar quién contesta. Inténtalo otra vez.'); }
  };
  const send = async () => {
    if (!draft.trim() || busy) return;
    setBusy('send');
    setError(null);
    try {
      await crm(token, `/api/leads/${leadId}/whatsapp`, { method: 'POST', body: { body: draft } });
      setDraft('');
      setMode('human');
      atEnd.current = true;
      await load();
      onChange?.();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se ha podido enviar.'); }
    finally { setBusy(''); boxRef.current?.focus(); }
  };
  const markDone = async () => {
    setError(null);
    try { await crm(token, `/api/leads/${leadId}`, { method: 'PATCH', body: { wa_done: true } }); setDoneAt(new Date().toISOString()); onChange?.(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se ha podido guardar.'); }
  };
  const write = async () => {
    setBusy('draft');
    setError(null);
    try { setDraft((await crm<{ text: string }>(token, `/api/leads/${leadId}/whatsapp/draft`, { method: 'POST' })).text); }
    catch (e) { setError(e instanceof Error ? e.message : 'No ha podido escribir el borrador.'); }
    finally { setBusy(''); boxRef.current?.focus(); }
  };

  if (loading) return <div className={cn('flex items-center gap-2 text-sm text-white/65', fill && 'flex-1 justify-center')} role="status"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Cargando la conversación…</div>;

  const end = windowEnd(lastIn);
  const last = messages[messages.length - 1];
  const canClose = mode === 'human' && last?.direction === 'in' && !(doneAt && Date.parse(doneAt) >= Date.parse(last.created_at));
  const close = canClose && <button type="button" disabled={!!busy} onClick={markDone} className="min-h-10 px-2 text-sm font-semibold text-[var(--signal)] hover:underline cursor-pointer">No hace falta contestar</button>;
  return (
    <div className={cn('flex flex-col min-w-0', fill ? 'flex-1 min-h-0' : 'gap-4')}>
      {WA_API && !setterOn && <p className={cn('text-sm rounded-xl border border-[var(--portal-line-strong)] px-3 py-2', fill && 'mx-4 mt-3')}>Gisella está apagada: no contesta sola. Puedes escribir tú.</p>}

      {WA_API && chat && showModes && (
        <div className={cn('flex items-center gap-x-3 gap-y-1.5 flex-wrap', fill && 'px-4 py-2 border-b border-[var(--portal-line)]')}>
          <div role="radiogroup" aria-label="Quién contesta" className="pn-seg">
            {modes(chat).map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => changeMode(m.id)} className="pn-seg-btn">
                <m.icon className="w-4 h-4" aria-hidden="true" /> {m.label}
              </button>
            ))}
          </div>
          <span className="text-sm text-white/65">{modes(chat).find((m) => m.id === mode)?.hint}</span>
        </div>
      )}

      <div className={cn('relative', fill && 'flex-1 min-h-0 flex flex-col')}>
        <ol ref={listRef} tabIndex={0} onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; if (atEnd.current) setUnseen(false); }} className={cn('flex flex-col gap-1.5 overflow-y-auto overscroll-contain', fill ? 'flex-1 min-h-0 px-4 md:px-6 py-5' : 'max-h-[46vh] pr-1')} aria-label="Mensajes" aria-live="polite">
          {messages.length === 0 && <li className="m-auto max-w-xs text-center text-white/65">Todavía no hay mensajes de WhatsApp con esta persona.</li>}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const sep = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
            const v = readMessage(m);
            const grouped = !sep && prev.direction === m.direction && prev.author === m.author && !v.template;
            return (
              <li key={m.id} className="contents">
                {sep && <span className="self-center my-3 text-[13px] font-medium text-white/65 first-letter:uppercase">{dayLabel(m.created_at)}</span>}
                <div className={cn('pn-bubble', m.direction === 'in' ? 'pn-bubble-in' : m.author === 'human' ? 'pn-bubble-team' : 'pn-bubble-ai', !grouped && !sep && 'mt-2', v.failed && 'pn-bubble-failed')}>
                  {!grouped && AUTHOR[m.author] && <span className="block text-[13px] font-semibold mb-0.5 pn-bubble-author">{AUTHOR[m.author]}{v.template && ` · ${v.template}`}</span>}
                  {v.media && <span className="flex items-center gap-1.5 font-medium"><Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" /> {v.media}</span>}
                  {v.media && <span className="block text-[13px] pn-bubble-time">Desde el CRM no se puede abrir. Pídele que te lo mande por email.</span>}
                  {v.text && <Body text={v.text} />}
                  <span className="flex items-center justify-end gap-1 text-[12px] mt-1 pn-bubble-time tabular-nums">{time(m.created_at)}{m.direction === 'out' && !v.failed && <Ticks status={m.status} />}</span>
                </div>
                {v.failed && <p className="self-end max-w-[min(78%,560px)] flex gap-1.5 text-[13px] text-[var(--danger)] mb-1"><AlertCircle className="w-4 h-4 mt-px shrink-0" aria-hidden="true" /> No le ha llegado: {v.failed}</p>}
              </li>
            );
          })}
        </ol>
        {unseen && <button type="button" onClick={toEnd} className="absolute bottom-3 left-1/2 -translate-x-1/2 h-10 px-4 rounded-full portal-cta text-sm inline-flex items-center gap-2 cursor-pointer"><ArrowDown className="w-4 h-4" aria-hidden="true" /> Mensajes nuevos</button>}
      </div>

      <div className={cn(fill && 'border-t border-[var(--portal-line)] px-4 md:px-6 py-3 max-h-[60%] overflow-y-auto')}>
        {!WA_API ? (
          <p className="text-sm text-white/65">Mensajes de cuando el WhatsApp estaba en el CRM. Los nuevos están en la app de WhatsApp.</p>
        ) : end ? (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <button type="button" disabled={!!busy} onClick={write} className="pn-btn-ghost !h-10 disabled:opacity-50">{busy === 'draft' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" />} {busy === 'draft' ? 'Gisella está escribiendo…' : draft ? 'Escribirlo de nuevo' : 'Que lo escriba Gisella'}</button>
              <label className="sr-only" htmlFor={`wa-quick-${leadId}`}>Insertar un texto preparado</label>
              <select id={`wa-quick-${leadId}`} value="" disabled={!!busy} onChange={(e) => { const q = QUICK[Number(e.target.value)]; if (q) { setDraft(draft.trim() ? `${draft.trimEnd()}\n\n${q.text}` : q.text); boxRef.current?.focus(); } }} className="h-10 w-32 rounded-full border border-[var(--portal-line-strong)] px-3 text-sm cursor-pointer">
                <option value="">Insertar…</option>
                {QUICK.map((q, i) => <option key={q.label} value={i}>{q.label}</option>)}
              </select>
              {close}
            </div>
            <label htmlFor={`wa-draft-${leadId}`} className="sr-only">Mensaje</label>
            <div className="flex gap-2 items-end">
              <textarea
                ref={boxRef}
                id={`wa-draft-${leadId}`}
                rows={1}
                maxLength={4000}
                value={draft}
                disabled={!!busy}
                placeholder="Escribe un mensaje…"
                aria-describedby={`wa-note-${leadId}`}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                className="flex-1 min-w-0 px-4 py-2.5 rounded-2xl border text-[15px] resize-none leading-relaxed disabled:opacity-60"
              />
              <button type="button" onClick={send} disabled={!!busy || !draft.trim()} aria-label="Enviar" className="h-11 w-11 shrink-0 rounded-full portal-cta inline-flex items-center justify-center disabled:opacity-40 cursor-pointer">{busy === 'send' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send className="w-5 h-5" aria-hidden="true" />}</button>
            </div>
            <p id={`wa-note-${leadId}`} className="mt-2 text-[13px] text-white/65">{chat && mode === 'ai' ? 'Si escribes tú, Gisella deja de contestar aquí. ' : ''}Puedes escribirle hasta {dayLabel(end).toLowerCase()} a las {time(end)}.</p>
          </>
        ) : (
          <>
            <p className="text-sm text-white/65 mb-3">{lastIn ? 'Han pasado más de 24 horas desde su último mensaje.' : 'Todavía no os ha escrito por WhatsApp.'} Para escribirle desde admisiones hace falta una plantilla. También puedes usar el email o tu WhatsApp.</p>
            <LeadMessages leadId={leadId} token={token} label="Elegir mensaje" primary onSent={async () => { atEnd.current = true; await load(); onChange?.(); }} />
            {close}
          </>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
      </div>
    </div>
  );
}
