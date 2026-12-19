'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Send, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Msg {
  id: string;
  direction: 'in' | 'out';
  author: 'lead' | 'ai' | 'human' | 'system';
  body: string;
  created_at: string;
}

const AUTHOR: Record<Msg['author'], string> = { lead: '', ai: 'IA', human: 'Equipo', system: 'Plantilla' };
const MODES = [
  { id: 'ai', label: 'La lleva la IA' },
  { id: 'human', label: 'La llevo yo' },
  { id: 'off', label: 'No escribir' },
] as const;

const when = (iso: string) =>
  new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/**
 * La conversación de WhatsApp del lead con el setter: qué ha dicho la persona, qué ha contestado la IA y qué
 * ha escrito el equipo. Se puede tomar el control (la IA deja de contestar) y escribir desde aquí.
 */
export default function WhatsAppThread({ leadId, token, onChange }: { leadId: string; token?: string; onChange?: () => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [mode, setMode] = useState<'ai' | 'human' | 'off'>('ai');
  const [windowOpen, setWindowOpen] = useState(false);
  const [setterOn, setSetterOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`/api/leads/${leadId}/whatsapp`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const d = await res.json();
      setMessages(d.messages || []);
      setMode(d.mode || 'ai');
      setWindowOpen(!!d.windowOpen);
      setSetterOn(!!d.setterOn);
    }
    setLoading(false);
  }, [leadId, token]);

  useEffect(() => {
    setLoading(true);
    load();
    // Se refresca sola mientras está abierta: la IA puede estar contestando
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => endRef.current?.scrollIntoView({ block: 'end' }), [messages.length]);

  const changeMode = async (m: typeof mode) => {
    if (!token || m === mode) return;
    setMode(m);
    await fetch(`/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ setter_mode: m }),
    });
    onChange?.();
  };

  const send = async () => {
    if (!token || !draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: draft }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'No se pudo enviar');
      setDraft('');
      setMode('human');
      await load();
      onChange?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="flex items-center gap-2 text-sm text-white/50"><Loader2 className="w-4 h-4 animate-spin" /> Cargando la conversación…</p>;

  return (
    <div className="flex flex-col gap-4">
      {!setterOn && (
        <p className="text-xs text-white/55 rounded-xl border border-white/10 p-3">
          El setter con IA aún no está activado (falta conectar la API de WhatsApp o la de Claude). Aquí verás la conversación cuando lo esté.
        </p>
      )}

      <div role="group" aria-label="Quién lleva la conversación" className="flex flex-wrap gap-1.5">
        {MODES.map((m) => (
          <button key={m.id} onClick={() => changeMode(m.id)} aria-pressed={mode === m.id} className="pn-chip">
            {m.id === 'ai' ? <Bot className="w-3.5 h-3.5" aria-hidden="true" /> : <UserRound className="w-3.5 h-3.5" aria-hidden="true" />}
            {m.label}
          </button>
        ))}
      </div>

      <ol className="flex flex-col gap-2 max-h-[46vh] overflow-y-auto pr-1" aria-label="Mensajes">
        {messages.length === 0 && <li className="text-sm text-white/45">Todavía no hay mensajes de WhatsApp con esta persona.</li>}
        {messages.map((m) => (
          <li key={m.id} className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', m.direction === 'in' ? 'self-start bg-white/[0.06]' : 'self-end bg-[var(--signal)]/[0.16]')}>
            {AUTHOR[m.author] && <span className="block text-[11px] font-semibold text-white/55 mb-0.5">{AUTHOR[m.author]}</span>}
            <span className="whitespace-pre-wrap break-words">{m.body}</span>
            <span className="block text-[11px] text-white/40 mt-1 text-right">{when(m.created_at)}</span>
          </li>
        ))}
        <div ref={endRef} />
      </ol>

      <div>
        <label htmlFor={`wa-draft-${leadId}`} className="block text-xs text-white/50 mb-1.5">
          {windowOpen ? 'Escribir como equipo (la IA deja de contestar a esta persona)' : 'Han pasado más de 24 h desde su último mensaje: WhatsApp no deja escribirle texto libre. Llámale o espera a que vuelva a escribir.'}
        </label>
        <div className="flex gap-2">
          <textarea
            id={`wa-draft-${leadId}`}
            rows={2}
            value={draft}
            disabled={!windowOpen || busy}
            onChange={(e) => setDraft(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl border text-sm resize-none disabled:opacity-50"
          />
          <button onClick={send} disabled={!windowOpen || busy || !draft.trim()} className="self-end h-10 px-4 rounded-full portal-cta text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" aria-hidden="true" />} Enviar
          </button>
        </div>
        {error && <p role="alert" className="mt-2 text-xs text-[var(--danger,#ff7a7a)]">{error}</p>}
      </div>
    </div>
  );
}
