'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, Loader2, PauseCircle, Send, UserRound } from 'lucide-react';
import { WA_API, gisellaChats } from '@/lib/conversation';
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

const AUTHOR: Record<Msg['author'], string> = { lead: '', ai: 'Gisella', human: 'Equipo', system: 'Plantilla' };
const modes = (chat: boolean): { id: Mode; label: string; hint: string; icon: typeof Bot }[] => [
  ...(chat ? [{ id: 'ai' as const, label: 'Gisella', hint: 'Gisella contesta sola', icon: Bot }] : []),
  { id: 'human', label: chat ? 'Yo' : 'Activa', hint: chat ? 'Contestas tú; Gisella no escribe' : 'Contesta el equipo', icon: UserRound },
  { id: 'off', label: 'Pausa', hint: 'Nadie escribe a esta persona', icon: PauseCircle },
];

const TZ = 'Europe/Madrid';
const time = (iso: string) => new Intl.DateTimeFormat('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
function dayLabel(iso: string): string {
  const k = dayKey(iso);
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86400000).toISOString());
  if (k === today) return 'Hoy';
  if (k === yesterday) return 'Ayer';
  return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
}

/** Separa el aviso de fallo que guarda el motor («[No enviado: …]») del texto del mensaje. */
function splitFailure(m: Msg): { text: string; failed: string | null } {
  const match = m.body.match(/\n\n\[No enviado: ([^\]]*)\]$/);
  if (match) return { text: m.body.slice(0, match.index), failed: match[1] };
  return { text: m.body, failed: m.status === 'failed' ? 'error' : null };
}

/**
 * La conversación de WhatsApp de un lead: lo que dice la persona, lo que contesta Gisella y lo que escribe el equipo.
 * Se puede tomar el control (Gisella deja de contestar) y escribir desde aquí, por la API, con el número de admisiones.
 * `fill` la estira a todo el alto disponible (bandeja de conversaciones); sin él, se usa dentro de la ficha del lead.
 */
export default function WhatsAppThread({
  leadId,
  token,
  onChange,
  fill = false,
  showModes = true,
}: {
  leadId: string;
  token?: string;
  onChange?: () => void;
  fill?: boolean;
  showModes?: boolean;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [mode, setMode] = useState<Mode>(gisellaChats() ? 'ai' : 'human');
  const [chat, setChat] = useState(gisellaChats());
  const [windowOpen, setWindowOpen] = useState(false);
  const [setterOn, setSetterOn] = useState(false);
  const [canTemplate, setCanTemplate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`/api/leads/${leadId}/whatsapp`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const d = await res.json();
      setMessages(d.messages || []);
      setChat(!!d.chat);
      setMode(!d.chat && d.mode !== 'off' ? 'human' : d.mode || 'ai');
      setWindowOpen(!!d.windowOpen);
      setSetterOn(!!d.setterOn);
      setCanTemplate(!!d.canTemplate);
    }
    setLoading(false);
  }, [leadId, token]);

  useEffect(() => {
    setLoading(true);
    setDraft('');
    setError(null);
    load();
    // Se refresca sola mientras está abierta: Gisella puede estar contestando
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, loading]);

  const changeMode = async (m: Mode) => {
    if (!token || m === mode) return;
    const prev = mode;
    setMode(m);
    const res = await fetch(`/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ setter_mode: m }),
    }).catch(() => null);
    if (!res?.ok) {
      setMode(prev);
      setError('No se pudo cambiar quién lleva la conversación. Inténtalo otra vez.');
      return;
    }
    onChange?.();
  };

  const post = async (payload: Record<string, string>) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'No se pudo enviar');
      if (payload.body) setDraft('');
      setMode('human');
      await load();
      onChange?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const send = () => draft.trim() && post({ body: draft });

  if (loading) {
    return (
      <div className={cn('flex items-center gap-2 text-sm text-white/50', fill && 'flex-1 justify-center')}>
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Cargando la conversación…
      </div>
    );
  }

  let lastDay = '';
  return (
    <div className={cn('flex flex-col', fill ? 'flex-1 min-h-0' : 'gap-4')}>
      {WA_API && !setterOn && (
        <p className={cn('text-xs text-white/60 rounded-xl border border-white/10 px-3 py-2', fill && 'mx-4 mt-3')}>
          WhatsApp por la API aún no está conectado del todo: verás la conversación, pero no se enviarán mensajes.
        </p>
      )}

      {WA_API && chat && showModes && (
        <div className={cn('flex items-center gap-3 flex-wrap', fill && 'px-4 py-2.5 border-b border-white/10')}>
          <div role="radiogroup" aria-label="Quién contesta" className="pn-seg">
            {modes(chat).map((m) => (
              <button key={m.id} role="radio" aria-checked={mode === m.id} title={m.hint} onClick={() => changeMode(m.id)} className="pn-seg-btn">
                <m.icon className="w-3.5 h-3.5" aria-hidden="true" />
                {m.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-white/55">{modes(chat).find((m) => m.id === mode)?.hint}</span>
        </div>
      )}

      <ol ref={listRef} className={cn('flex flex-col gap-1.5 overflow-y-auto overscroll-contain', fill ? 'flex-1 min-h-0 px-4 py-4' : 'max-h-[46vh] pr-1')} aria-label="Mensajes" aria-live="polite">
        {messages.length === 0 && (
          <li className="m-auto max-w-xs text-center text-sm text-white/50">
            {chat && mode === 'ai' ? 'Aún no hay mensajes. Gisella le escribirá en cuanto pueda (hace falta la plantilla de primer mensaje aprobada).' : 'Todavía no hay mensajes de WhatsApp con esta persona.'}
          </li>
        )}
        {messages.map((m, i) => {
          const day = dayKey(m.created_at);
          const sep = day !== lastDay;
          lastDay = day;
          const { text, failed } = splitFailure(m);
          const prev = messages[i - 1];
          const grouped = !sep && prev && prev.direction === m.direction && prev.author === m.author;
          return (
            <li key={m.id} className="contents">
              {sep && <span className="self-center my-2 text-[11px] font-medium text-white/45 first-letter:uppercase">{dayLabel(m.created_at)}</span>}
              <div className={cn('pn-bubble', m.direction === 'in' ? 'pn-bubble-in' : m.author === 'ai' ? 'pn-bubble-ai' : 'pn-bubble-team', grouped && 'mt-[-2px]', failed && 'pn-bubble-failed')}>
                {!grouped && AUTHOR[m.author] && <span className="block text-[11px] font-semibold mb-0.5 pn-bubble-author">{AUTHOR[m.author]}</span>}
                <span className="whitespace-pre-wrap break-words">{text}</span>
                <span className="flex items-center justify-end gap-1 text-[11px] mt-1 pn-bubble-time">
                  {failed && <><AlertCircle className="w-3 h-3" aria-hidden="true" /> No enviado ·</>}
                  {time(m.created_at)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <div className={cn(fill && 'border-t border-white/10 px-4 py-3 bg-[var(--portal-surface)]')}>
        {!WA_API ? (
          <p className="text-xs text-white/60">Mensajes de cuando el WhatsApp estaba en el CRM. Los nuevos están en la app de WhatsApp.</p>
        ) : windowOpen ? (
          <>
            <label htmlFor={`wa-draft-${leadId}`} className="sr-only">Mensaje</label>
            <div className="flex gap-2 items-end">
              <textarea
                id={`wa-draft-${leadId}`}
                rows={Math.min(5, Math.max(1, draft.split('\n').length))}
                value={draft}
                disabled={busy}
                placeholder={chat && mode === 'ai' ? 'Escribe para tomar el control (Gisella dejará de contestar)…' : 'Escribe un mensaje…'}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                className="flex-1 px-3.5 py-2.5 rounded-2xl border text-sm resize-none leading-relaxed disabled:opacity-50"
              />
              <button onClick={send} disabled={busy || !draft.trim()} aria-label="Enviar" className="h-11 w-11 shrink-0 rounded-full portal-cta inline-flex items-center justify-center disabled:opacity-40 cursor-pointer">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-white/45">Sale por WhatsApp desde el número de admisiones. Intro envía; Mayús + Intro, salto de línea.</p>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <p className="text-xs text-white/60">
              {messages.length === 0 ? 'Todavía no ha escrito por WhatsApp.' : 'Han pasado más de 24 h desde su último mensaje.'} {canTemplate ? 'WhatsApp solo deja escribirle con una plantilla aprobada.' : 'Desde aquí ya no se le puede contestar: escríbele desde tu móvil con el botón de WhatsApp de su ficha.'}
            </p>
            {canTemplate && (
              <button onClick={() => post({ template: 'followup' })} disabled={busy} className="shrink-0 h-9 px-4 rounded-full portal-cta text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-3.5 h-3.5" aria-hidden="true" />} Enviar plantilla de seguimiento
              </button>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-xs text-[var(--danger,#ff7a7a)]">{error}</p>}
      </div>
    </div>
  );
}
