'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlarmClock, Bot, CalendarCheck, Check, ChevronDown, Clock, MessageCircle, Phone, PhoneOff, Sparkles, X } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import type { Cohort } from '@/lib/admissions';
import type { LeadAction } from '@/lib/leadActions';
import { daysUntilDiscard, phoneFlag } from '@/lib/leadActions';
import { leadInterest, leadWaContext, statusMeta } from '@/components/portal/leadMeta';
import { TOMAS_CHATS, conversationState, lastPreview } from '@/lib/conversation';
import { cn } from '@/lib/utils';
import { MoreMenu } from '@/components/portal/ui';

const CLOSED: Lead['status'][] = ['lost', 'enrolled', 'paid'];

/** Fin del día de hoy en Madrid, en milisegundos. */
function endOfTodayMadrid(now = new Date()): number {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  // 23:59 de Madrid ≈ 22:59/21:59 UTC; con margen de una hora basta para la cola
  return new Date(`${ymd}T23:59:59Z`).getTime() - 3600000;
}

/** Conversaciones que Gisella ha pasado al equipo y esperan respuesta: lo primero del día, lo más antiguo arriba. */
export function handoffs(leads: Lead[], now = new Date()): Lead[] {
  return leads
    .filter((l) => conversationState(l, now.getTime()) === 'needs_team')
    .sort((a, b) => new Date(a.wa_last!.created_at).getTime() - new Date(b.wa_last!.created_at).getTime());
}

/** Lo que toca hacer hoy: leads abiertos cuya próxima acción ya ha llegado (los nuevos sin tocar, siempre). Lo que lleva Gisella no entra. */
export function dueToday(leads: Lead[], now = new Date()): Lead[] {
  const limit = endOfTodayMadrid(now);
  return leads
    .filter((l) => !CLOSED.includes(l.status))
    .filter((l) => !['tomas', 'awaiting_tomas', 'needs_team'].includes(conversationState(l, now.getTime())))
    .filter((l) => {
      const due = l.next_action_at ?? (l.status === 'new' ? l.created_at : null);
      return due !== null && new Date(due).getTime() <= limit;
    })
    .sort((a, b) => {
      // Primero los nuevos (cuanto más esperan, peor), después lo más atrasado
      if ((a.status === 'new') !== (b.status === 'new')) return a.status === 'new' ? -1 : 1;
      const da = new Date(a.next_action_at ?? a.created_at).getTime();
      const db = new Date(b.next_action_at ?? b.created_at).getTime();
      return da - db;
    });
}

function waiting(l: Lead, now = Date.now()): { text: string; urgent: boolean } {
  if (l.status === 'new') {
    const h = Math.floor((now - new Date(l.created_at).getTime()) / 3600000);
    const text = h < 1 ? 'Entró hace menos de 1 h' : h < 48 ? `Sin atender · ${h} h` : `Sin atender · ${Math.floor(h / 24)} días`;
    return { text, urgent: h >= 2 };
  }
  const due = new Date(l.next_action_at!).getTime();
  const days = Math.floor((now - due) / 86400000);
  if (days >= 1) return { text: `Atrasado ${days} ${days === 1 ? 'día' : 'días'}`, urgent: true };
  return { text: due > now ? 'Para hoy' : 'Toca ya', urgent: false };
}

function waitedFor(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} días`;
}

function lastNote(notes: string | null): string {
  const line = (notes || '').trim().split('\n').filter(Boolean).pop() || '';
  return line.length > 110 ? `${line.slice(0, 110)}…` : line;
}

/**
 * La lista de trabajo del día: a quién hay que escribir o llamar ahora, con un botón para cada resultado.
 * Cada botón cambia la etapa, deja la nota con la fecha y programa el siguiente contacto (ver src/lib/leadActions.ts).
 */
export default function TodayQueue({
  leads,
  cohorts,
  token,
  onChange,
  onOpen,
}: {
  leads: Lead[];
  cohorts: Cohort[];
  token?: string;
  onChange: () => void | Promise<void>;
  onOpen: (id: string) => void;
}) {
  const due = useMemo(() => dueToday(leads), [leads]);
  const passed = useMemo(() => handoffs(leads), [leads]);
  const withTomas = useMemo(() => {
    let active = 0;
    let waiting = 0;
    for (const l of leads) {
      const st = conversationState(l);
      if (st === 'tomas' && !CLOSED.includes(l.status)) active++;
      if (st === 'awaiting_tomas') waiting++;
    }
    return { active, waiting };
  }, [leads]);
  const [busy, setBusy] = useState<string | null>(null);
  const [calling, setCalling] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const act = async (lead: Lead, action: LeadAction, extra: { detail?: string; days?: number } = {}) => {
    if (!token) return;
    setBusy(lead.id);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, ...extra }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'No se pudo guardar');
      setCalling(null);
      await onChange();
    } catch (e: any) {
      setError(`${lead.name}: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  const discard = (lead: Lead) => {
    const reason = window.prompt(`¿Por qué descartas a ${lead.name}? (opcional)`, '');
    if (reason === null) return;
    act(lead, 'not_fit', { detail: reason });
  };

  const urgent = due.filter((l) => waiting(l).urgent).length;
  const shown = expanded ? due : due.slice(0, 8);
  const btn = 'pn-btn-ghost';

  return (
    <section aria-label="Hoy toca" className="space-y-4">
      {passed.length > 0 && (
        <div className="rounded-2xl border border-[var(--signal)]/40 bg-[var(--signal)]/[0.06] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--signal)] flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {TOMAS_CHATS
              ? `Gisella te ha pasado ${passed.length === 1 ? '1 conversación' : `${passed.length} conversaciones`}`
              : passed.length === 1 ? '1 persona espera tu respuesta en WhatsApp' : `${passed.length} personas esperan tu respuesta en WhatsApp`}
          </p>
          <ul className="mt-1.5 divide-y divide-white/10">
            {passed.map((lead) => (
              <li key={lead.id} className="py-2 flex items-center gap-3">
                <button onClick={() => onOpen(lead.id)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <span className="flex items-center gap-2">
                    <span className="text-base leading-none" aria-hidden="true">{phoneFlag(lead.phone)}</span>
                    <span className="text-sm font-semibold truncate">{lead.name}</span>
                    <span className="text-xs text-white/50 shrink-0">{waitedFor(lead.wa_last!.created_at)}</span>
                  </span>
                  <span className="block text-xs text-white/60 mt-0.5 truncate">«{lastPreview(lead)}»</span>
                </button>
                <Link href={`/portal/conversaciones?lead=${lead.id}`} className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full portal-cta text-xs">
                  Responder
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {due.length === 0 ? (
        <p className="card-liquid rounded-2xl px-4 py-4 text-sm text-white/60 flex items-center gap-2">
          <Check className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" /> No queda nadie por contactar hoy.
        </p>
      ) : (
        <div className="card-liquid rounded-2xl overflow-hidden">
        {urgent > 0 && (
          <p className="px-4 py-2.5 text-xs font-semibold text-[var(--danger)] border-b border-[var(--portal-line)]">
            {urgent === 1 ? '1 lleva retraso' : `${urgent} llevan retraso`}: empieza por arriba
          </p>
        )}
        <ul className="divide-y divide-[var(--portal-line)]">
          {shown.map((lead) => {
            const w = waiting(lead);
            const meta = statusMeta(lead.status, lead.kind);
            const interest = leadInterest(lead);
            const note = lastNote(lead.notes);
            const isBusy = busy === lead.id;
            return (
              <li key={lead.id} className="px-4 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
                <button onClick={() => onOpen(lead.id)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="text-base leading-none" aria-hidden="true">{phoneFlag(lead.phone)}</span>
                    <span className="text-sm font-semibold truncate">{lead.name}</span>
                    <span className={cn('px-2 py-0.5 text-[11px] rounded-full inline-flex items-center gap-1.5', meta.badgeClass)}>
                      <span className={cn('w-1.5 h-1.5 rounded-full', meta.dotColor)} />
                      {meta.label}
                    </span>
                    <span className={cn('inline-flex items-center gap-1 text-xs', w.urgent ? 'text-[var(--danger,#e5484d)] font-semibold' : 'text-white/50')}>
                      <Clock className="w-3 h-3" aria-hidden="true" /> {w.text}
                    </span>
                    {(lead.contact_attempts ?? 0) > 0 && <span className="text-xs text-white/45">· {lead.contact_attempts} {lead.contact_attempts === 1 ? 'intento' : 'intentos'}</span>}
                    {(() => {
                      const left = daysUntilDiscard(lead);
                      return left !== null && left <= 3 ? (
                        <span className="text-xs font-semibold text-[var(--danger,#e5484d)]">
                          · {left <= 1 ? 'Se descarta mañana' : `Se descarta en ${left} días`}
                        </span>
                      ) : null;
                    })()}
                  </span>
                  <span className="block text-xs text-white/55 mt-1 truncate">
                    {interest || 'Sin programa'}
                    {note ? ` · ${note}` : ''}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {calling === lead.id ? (
                    <>
                      <span className="text-xs text-white/55 mr-1">¿Cómo ha ido?</span>
                      <button disabled={isBusy} onClick={() => act(lead, 'no_answer')} className={btn}><PhoneOff className="w-3.5 h-3.5" /> No contesta</button>
                      <button disabled={isBusy} onClick={() => act(lead, 'interested')} className={btn}><Sparkles className="w-3.5 h-3.5" /> Interesado</button>
                      <button disabled={isBusy} onClick={() => act(lead, 'booked')} className={btn}><CalendarCheck className="w-3.5 h-3.5" /> Llamada agendada</button>
                      <button disabled={isBusy} onClick={() => act(lead, 'call')} className={btn}><Check className="w-3.5 h-3.5" /> Hablado</button>
                      <button disabled={isBusy} onClick={() => setCalling(null)} className={btn} aria-label="Cancelar"><X className="w-3.5 h-3.5" /></button>
                    </>
                  ) : (
                    <>
                      {lead.phone && (
                        <Link href={`/portal/conversaciones?lead=${lead.id}`} className="pn-btn-ghost">
                          <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                        </Link>
                      )}
                      {lead.phone && (
                        <a href={`tel:${lead.phone}`} onClick={() => setCalling(lead.id)} className="pn-btn-ghost">
                          <Phone className="w-4 h-4" aria-hidden="true" /> Llamar
                        </a>
                      )}
                      <MoreMenu
                        label={`Más acciones para ${lead.name}`}
                        items={[
                          { label: 'Apuntar resultado de llamada', icon: <Check />, onSelect: () => setCalling(lead.id), disabled: isBusy },
                          ...[1, 3, 7].map((d) => ({ label: d === 1 ? 'Posponer a mañana' : `Posponer ${d} días`, icon: <Clock />, onSelect: () => act(lead, 'snooze', { days: d }), disabled: isBusy })),
                          { label: 'Descartar', icon: <X />, onSelect: () => discard(lead), danger: true, disabled: isBusy },
                        ]}
                      />
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        </div>
      )}

      {due.length > 8 && (
        <button onClick={() => setExpanded((e) => !e)} className="mt-2 text-xs font-medium text-[var(--signal)] cursor-pointer">
          {expanded ? 'Ver menos' : `Ver los ${due.length}`}
        </button>
      )}
      {(withTomas.active > 0 || withTomas.waiting > 0) && (
        <p className="mt-3 pt-3 border-t border-white/10 text-xs text-white/55 flex items-center gap-1.5 flex-wrap">
          <Bot className="w-3.5 h-3.5 text-[var(--signal)]" aria-hidden="true" />
          {withTomas.active > 0 && <span>Gisella lleva {withTomas.active} {withTomas.active === 1 ? 'conversación' : 'conversaciones'}</span>}
          {withTomas.active > 0 && withTomas.waiting > 0 && <span aria-hidden="true">·</span>}
          {withTomas.waiting > 0 && <span>{withTomas.waiting} {withTomas.waiting === 1 ? 'lead espera' : 'leads esperan'} su primer mensaje</span>}
          <Link href="/portal/conversaciones" className="text-[var(--signal)] font-medium ml-1">Ver conversaciones</Link>
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-[var(--danger,#e5484d)]">{error}</p>}
    </section>
  );
}
