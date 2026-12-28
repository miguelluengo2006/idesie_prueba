'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowUp, Check, Copy, MessageCircle, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext } from '@/app/portal/leads/context';
import { crm } from '@/components/portal/crmApi';
import { MAX_CHARS, type ChatTurn, type GisellaCard } from '@/lib/gisella';
import { waRecipient } from '@/lib/phone';
import { cn } from '@/lib/utils';

type Entry = ChatTurn & { cards?: GisellaCard[] };
const OPEN_EVENT = 'gisella-open';

/** Abre a Gisella desde cualquier sitio del CRM; con `ask` se lo pregunta directamente. */
export const openGisella = (detail: { ask?: string; leadId?: string } = {}) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail }));

const IDEAS = ['¿Por quién empiezo hoy?', 'Resúmeme las llamadas de hoy', '¿Qué alumnos me necesitan?', '¿Quién preguntó por el precio y no ha reservado?'];

export default function GisellaPanel() {
  const { session } = useAuth();
  const token = session?.access_token;
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState('');
  const focusId = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  // La persona que hay abierta en pantalla, para poder decir «escríbele»
  const urlLead = params?.get('lead') || (pathname?.startsWith('/portal/solicitudes') || pathname?.startsWith('/portal/cuotas') ? null : params?.get('open')) || null;

  const ask = useCallback(async (text: string, leadId?: string | null) => {
    const q = text.trim().slice(0, MAX_CHARS);
    if (!q || busy) return;
    const next: Entry[] = [...entries, { role: 'user', text: q }];
    setEntries(next);
    setDraft('');
    setError('');
    setFailed('');
    setBusy(true);
    if (leadId) focusId.current = leadId;
    try {
      const r = await crm<{ text: string; cards: GisellaCard[] }>(token, '/api/gisella', { method: 'POST', body: { turns: next.map(({ role, text: t, cards }) => ({ role, text: cards?.length ? `${t}\n${cards.map(describe).join('\n')}`.trim() : t })), focusId: leadId || urlLead || focusId.current } });
      setEntries([...next, { role: 'assistant', text: r.text, cards: r.cards }]);
    } catch (e) {
      setEntries(entries);
      setFailed(q);
      setError(e instanceof Error ? e.message : 'No he podido contestar.');
    } finally {
      setBusy(false);
    }
  }, [busy, entries, token, urlLead]);

  const askRef = useRef(ask);
  askRef.current = ask;
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ ask?: string; leadId?: string }>).detail || {};
      lastFocus.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      if (d.ask) askRef.current(d.ask, d.leadId);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const close = () => {
    setOpen(false);
    lastFocus.current?.focus?.();
  };
  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); lastFocus.current?.focus?.(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [entries, busy, error]);

  if (!open) return null;
  return (
    <aside
      role="dialog"
      aria-label="Gisella, tu ayudante"
      className="fixed z-[110] inset-0 md:inset-y-0 md:left-auto md:right-0 md:w-[420px] bg-[var(--portal-surface)] md:border-l border-[var(--portal-line-strong)] md:shadow-[-16px_0_40px_-24px_rgba(10,31,68,0.35)] flex flex-col"
    >
      <header className="shrink-0 h-16 px-4 flex items-center gap-3 border-b border-[var(--portal-line)]">
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold leading-tight">Gisella</h2>
          <p className="text-xs text-white/65">Tú decides qué se envía</p>
        </div>
        {entries.length > 0 && <button type="button" onClick={() => { setEntries([]); setError(''); focusId.current = null; input.current?.focus(); }} className="pn-btn-ghost">Empezar otra</button>}
        <button type="button" onClick={close} aria-label="Cerrar a Gisella" className="w-10 h-10 -mr-2 grid place-items-center rounded-full hover:bg-[var(--portal-surface-3)] cursor-pointer"><X className="w-5 h-5" aria-hidden="true" /></button>
      </header>

      <div ref={list} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-5 space-y-5" aria-live="polite">
        {entries.length === 0 && !busy && (
          <div>
            <p className="text-lg font-semibold">¿En qué te ayudo?</p>
            <div className="mt-4 flex flex-col items-start gap-2">
              {IDEAS.map((i) => <button key={i} type="button" onClick={() => ask(i)} className="pn-btn-ghost !h-auto min-h-11 !py-2 !px-4 !text-sm !whitespace-normal text-left">{i}</button>)}
            </div>
          </div>
        )}
        {entries.map((e, i) => e.role === 'user' ? (
          <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[var(--signal)] text-[var(--signal-ink)] px-4 py-2.5 text-[15px] whitespace-pre-wrap break-words">{e.text}</p>
        ) : (
          <div key={i} className="space-y-3">
            {e.text && <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{e.text}</p>}
            {e.cards?.map((c, j) => (c.kind === 'message' ? <MessageCard key={j} card={c} token={token} /> : <ActionCard key={j} card={c} token={token} />))}
          </div>
        ))}
        {busy && <p role="status" className="text-sm text-white/65 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[var(--signal)] animate-pulse motion-reduce:animate-none" aria-hidden="true" /> Mirando el CRM…</p>}
        {error && (
          <div role="alert" className="text-sm">
            <p className="text-[var(--danger)]">{error}</p>
            {failed && <button type="button" onClick={() => ask(failed)} className="pn-btn-ghost mt-2">Volver a intentarlo</button>}
          </div>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); ask(draft); }} className="shrink-0 border-t border-[var(--portal-line)] p-3 flex items-end gap-2" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}>
        <label htmlFor="gisella-q" className="sr-only">Pregunta a Gisella</label>
        <textarea
          id="gisella-q"
          ref={input}
          rows={Math.min(5, Math.max(1, draft.split('\n').length))}
          value={draft}
          maxLength={MAX_CHARS}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
          placeholder="Pregunta o pide un mensaje"
          className="flex-1 min-h-11 px-4 py-2.5 rounded-2xl border text-[15px] resize-none leading-relaxed"
        />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Preguntar" className="w-11 h-11 shrink-0 rounded-full portal-cta grid place-items-center disabled:opacity-40 cursor-pointer"><ArrowUp className="w-5 h-5" aria-hidden="true" /></button>
      </form>
    </aside>
  );
}

/** Para que recuerde lo que ya ha preparado al seguir la conversación. */
const describe = (c: GisellaCard) => (c.kind === 'message' ? `[Mensaje preparado para ${c.name}: «${c.text}»]` : `[Cambio propuesto para ${c.name}: ${c.label}]`);

const cardCls = 'rounded-2xl border border-[var(--portal-line-strong)] p-4';
const main = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full portal-cta text-sm cursor-pointer disabled:opacity-50';

function MessageCard({ card, token }: { card: Extract<GisellaCard, { kind: 'message' }>; token?: string }) {
  const { refetch } = useLeadsContext();
  const [text, setText] = useState(card.text);
  const [state, setState] = useState<'draft' | 'opened' | 'saved'>('draft');
  const [msg, setMsg] = useState('');
  const to = waRecipient(card.phone);
  const id = `gm-${card.leadId}`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setMsg('Copiado.'); } catch { setMsg('No se ha podido copiar. Selecciona el texto.'); }
  };
  const log = async () => {
    try {
      await crm(token, `/api/leads/${card.leadId}`, { method: 'PATCH', body: { action: 'whatsapp' } });
      setState('saved');
      setMsg('');
      await refetch();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo apuntar.'); }
  };
  return (
    <div className={cardCls}>
      <label htmlFor={id} className="block text-sm font-semibold">WhatsApp para {card.name}</label>
      <textarea id={id} value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(10, Math.max(3, Math.ceil(text.length / 42) + text.split('\n').length - 1))} className="mt-2 w-full rounded-xl border px-3 py-2.5 text-[15px] leading-relaxed resize-y" />
      <div className="mt-3 flex flex-wrap gap-2">
        {to && <a href={`https://wa.me/${to}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => setState((s) => (s === 'saved' ? s : 'opened'))} className={main}><MessageCircle className="w-4 h-4" aria-hidden="true" /> Abrir WhatsApp</a>}
        <button type="button" onClick={copy} className="pn-btn-ghost !h-10"><Copy className="w-4 h-4" aria-hidden="true" /> Copiar</button>
        {state === 'opened' && <button type="button" onClick={log} className="pn-btn-ghost !h-10">Ya le he escrito</button>}
      </div>
      {!to && <p className="mt-2 text-sm text-white/65">{card.phone ? 'Su teléfono no tiene prefijo de país: copia el texto.' : 'No tenemos su teléfono: copia el texto.'}</p>}
      {(state === 'saved' || msg) && <p role="status" className="mt-2 text-sm text-white/65">{state === 'saved' ? 'Apuntado en su ficha.' : msg}</p>}
    </div>
  );
}

function ActionCard({ card, token }: { card: Extract<GisellaCard, { kind: 'action' }>; token?: string }) {
  const { refetch } = useLeadsContext();
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'no'>('ask');
  const [error, setError] = useState('');
  const confirm = async () => {
    setState('busy');
    setError('');
    try {
      await crm(token, `/api/leads/${card.leadId}`, { method: 'PATCH', body: { action: card.action, ...(card.days ? { days: card.days } : {}), ...(card.detail ? { detail: card.detail } : {}), ...(card.action === 'interested' ? { status: 'admission' } : {}) } });
      setState('done');
      await refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      setState('ask');
    }
  };
  return (
    <div className={cn(cardCls, state === 'no' && 'opacity-60')}>
      <p className="text-sm font-semibold">{card.name}</p>
      <p className="mt-0.5 text-[15px]">{card.label}{card.detail ? `. ${card.detail}` : ''}</p>
      {state === 'done' ? (
        <p role="status" className="mt-3 text-sm font-semibold text-[var(--signal)] flex items-center gap-1.5"><Check className="w-4 h-4" aria-hidden="true" /> Guardado en su ficha</p>
      ) : state === 'no' ? (
        <p role="status" className="mt-3 text-sm">No se ha cambiado nada.</p>
      ) : (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={state === 'busy'} onClick={confirm} className={main}>Confirmar</button>
          <button type="button" disabled={state === 'busy'} onClick={() => setState('no')} className="pn-btn-ghost !h-10">No</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}

/** Botón de la barra de arriba. */
export function GisellaButton() {
  return (
    <button type="button" onClick={() => openGisella()} className="pn-top-search" aria-label="Preguntar a Gisella">
      <Sparkles className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" /> <span className="hidden sm:inline">Gisella</span>
    </button>
  );
}
