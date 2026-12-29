'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, MessageCircle, Phone, Sparkles, UserRound } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import Avatar from '@/components/portal/Avatar';
import CallOutcome from '@/components/portal/CallOutcome';
import { OutboxComposer } from '@/components/portal/OutboxComposer';
import WhatsAppThread from '@/components/portal/WhatsAppThread';
import { openGisella } from '@/components/portal/gisella/GisellaPanel';
import { crm } from '@/components/portal/crmApi';
import { leadInterest, statusMeta, whatsappUrl } from '@/components/portal/leadMeta';
import { MoreMenu } from '@/components/portal/ui';
import { formatCallDate, formatCallTime } from '@/lib/booking';
import { canReplyInCrm, lastPreview, tomasFacts } from '@/lib/conversation';
import { daysUntilDiscard, phoneCountry, phoneFlag } from '@/lib/leadActions';
import { lastNote, waitedFor, waiting } from '@/lib/todayWork';
import { KIND_LABEL, type OutboxItem } from '@/lib/outbox';
import type { WaTemplate } from '@/lib/waTemplates';
import type { StudentTodo } from './useStudentTodos';

export type FocusKind = 'responder' | 'enviar' | 'apuntar' | 'contactar' | 'alumnos';
export type FocusItem = { id: string; name: string; lead?: Lead; todo?: StudentTodo; send?: OutboxItem };
export const FOCUS_TITLE: Record<FocusKind, string> = { responder: 'Esperan tu respuesta', enviar: 'Por enviar', apuntar: '¿Cómo fue la llamada?', contactar: 'Por contactar', alumnos: 'Alumnos que te necesitan' };

/**
 * De una en una: la persona que toca, en grande, y lo que hay que hacer con ella. Al resolverla sale la siguiente.
 * La persona actual se queda en pantalla aunque deje de estar pendiente (al contestarle, por ejemplo) hasta pulsar «Siguiente».
 */
export default function Focus({ kind, items, templates = [], leads, token, refetch, onOpen, onExit }: { kind: FocusKind; items: FocusItem[]; templates?: WaTemplate[]; leads: Lead[]; token?: string; refetch: () => Promise<void>; onOpen: (id: string) => void; onExit: () => void }) {
  const [current, setCurrent] = useState<FocusItem | null>(items[0] ?? null);
  const [later, setLater] = useState<string[]>([]);
  const [handled, setHandled] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);

  const pending = items.filter((i) => !handled.includes(i.id));
  const rest = pending.filter((i) => i.id !== current?.id).sort((a, b) => later.indexOf(a.id) - later.indexOf(b.id));

  const go = (done: boolean) => {
    if (!current) return;
    if (done) setHandled((h) => [...h, current.id]);
    else setLater((l) => [...l.filter((x) => x !== current.id), current.id]);
    setCurrent(rest[0] ?? (done ? null : current));
  };
  // Al pasar de persona, el foco va a su nombre para que el lector de pantalla la anuncie
  const seen = useRef(current?.id);
  useEffect(() => {
    if (seen.current === current?.id) return;
    seen.current = current?.id;
    heading.current?.focus();
  }, [current?.id]);

  const total = handled.length + pending.length + (current && !pending.some((p) => p.id === current.id) && !handled.includes(current.id) ? 1 : 0);
  const lead = current?.lead ? leads.find((l) => l.id === current.id) ?? current.lead : null;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onExit} className="inline-flex items-center gap-2 min-h-10 text-sm font-medium text-white/70 hover:text-white cursor-pointer"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Volver a Hoy</button>
          {total > 0 && <p className="text-sm text-white/65 tabular-nums" role="status">{handled.length} de {total} hechas</p>}
        </div>
        {total > 0 && <div className="mt-3 h-1.5 rounded-full bg-[var(--portal-line-strong)] overflow-hidden" aria-hidden="true"><div className="h-full bg-[var(--signal)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(handled.length / total) * 100}%` }} /></div>}
      </div>

      {!current ? (
        <div className="card-liquid px-6 py-14 text-center">
          <CheckCircle2 className="w-10 h-10 mx-auto text-[var(--signal)]" aria-hidden="true" />
          <h2 ref={heading} tabIndex={-1} className="mt-4 text-xl font-semibold !outline-none">Todo resuelto</h2>
          <p className="mt-1 text-white/65">Aquí no queda nadie pendiente.</p>
          <button type="button" onClick={onExit} className="mt-6 h-11 px-6 rounded-full portal-cta text-sm cursor-pointer">Volver a Hoy</button>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px] items-start">
          <article key={current.id} className="card-liquid p-5 md:p-8 pn-in">
            {current.send ? (
              <>
                <div className="flex flex-wrap items-center gap-4">
                  <Avatar name={current.name} on size={60} />
                  <div className="min-w-0 flex-1 basis-48">
                    <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold leading-tight break-words !outline-none">{current.name}</h2>
                    <p className="mt-0.5 text-white/65">{KIND_LABEL[current.send.kind]}</p>
                  </div>
                  {current.send.leadId && leads.some((l) => l.id === current.send!.leadId) && <button type="button" onClick={() => onOpen(current.send!.leadId!)} className="pn-btn-ghost !h-10"><UserRound className="w-4 h-4" aria-hidden="true" /> Ficha</button>}
                </div>
                <p className="mt-4 mb-6 font-semibold text-[var(--signal)]">{current.send.why}</p>
                <OutboxComposer templates={templates} item={current.send} token={token} onSent={async () => { await refetch(); go(true); }} onSkip={async () => { await refetch(); go(true); }}>
                  {rest.length > 0 && <button type="button" onClick={() => go(false)} className="pn-btn-ghost !h-11 !px-5 !text-[15px] sm:ml-auto"><Clock className="w-4 h-4" aria-hidden="true" /> Luego</button>}
                </OutboxComposer>
              </>
            ) : current.todo ? (
              <>
                <div className="flex items-center gap-4"><Avatar name={current.name} on size={60} /><h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold !outline-none">{current.name}</h2></div>
                <p className="mt-6 rounded-2xl bg-[var(--portal-surface-3)] px-5 py-4 text-lg first-letter:uppercase">{current.todo.what}</p>
                <div className="mt-7 flex flex-wrap gap-2">
                  <Link href={current.todo.href} className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px]">{current.todo.cta} <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
                  {rest.length > 0 && <button type="button" onClick={() => go(false)} className="pn-btn-ghost !h-11 !px-5 !text-[15px] ml-auto"><Clock className="w-4 h-4" aria-hidden="true" /> Luego</button>}
                </div>
              </>
            ) : lead ? (
              <LeadCard kind={kind} lead={lead} heading={heading} token={token} refetch={refetch} hasNext={rest.length > 0} onNext={() => go(true)} onLater={() => go(false)} onOpen={() => onOpen(lead.id)} />
            ) : null}
          </article>

          {rest.length > 0 && (
            <aside aria-label="Después">
              <h2 className="font-semibold">Después</h2>
              <div className="mt-4 flex lg:flex-col gap-4 overflow-x-auto">
                {rest.slice(0, 4).map((i) => (
                  <button key={i.id} type="button" onClick={() => setCurrent(i)} className="flex items-center gap-3 text-left cursor-pointer shrink-0 max-w-full hover:text-[var(--signal)]">
                    <Avatar name={i.name} size={40} /><span className="text-sm font-medium truncate max-w-[170px]">{i.name}</span>
                  </button>
                ))}
              </div>
              {rest.length > 4 && <p className="mt-4 text-sm text-white/65">y {rest.length - 4} más</p>}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

function LeadCard({ kind, lead, heading, token, refetch, hasNext, onNext, onLater, onOpen }: { kind: FocusKind; lead: Lead; heading: React.RefObject<HTMLHeadingElement | null>; token?: string; refetch: () => Promise<void>; hasNext: boolean; onNext: () => void; onLater: () => void; onOpen: () => void }) {
  const [chat, setChat] = useState(kind === 'responder');
  const [asking, setAsking] = useState(kind === 'apuntar');
  const [wrote, setWrote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const country = phoneCountry(lead.phone);
  const why = kind === 'responder' && lead.wa_last ? `Escribió ${waitedFor(lead.wa_last.created_at)}` : kind === 'apuntar' ? `${formatCallDate(lead.call_at!)}, ${formatCallTime(lead.call_at!)}` : lead.status === 'new' || lead.next_action_at ? waiting(lead).text : '';
  const quote = kind !== 'responder' && lead.wa_last ? lastPreview(lead) : '';
  const note = lastNote(lead.notes);
  const left = daysUntilDiscard(lead);
  const facts = [
    ...tomasFacts(lead).filter((f) => f.label !== 'País'),
    { label: 'Etapa', value: statusMeta(lead.status, lead.kind).label },
    ...(lead.contact_attempts ? [{ label: 'Intentos', value: String(lead.contact_attempts) }] : []),
  ].slice(0, 4);

  const done = async () => { await refetch(); onNext(); };
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      await crm(token, `/api/leads/${lead.id}`, { method: 'PATCH', body });
      await done();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={lead.name} on size={60} />
        <div className="min-w-0 flex-1 basis-48">
          <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold leading-tight break-words !outline-none">{lead.name}</h2>
          <p className="mt-0.5 text-white/65">{country && <span aria-hidden="true">{phoneFlag(lead.phone)} </span>}{[country?.name, leadInterest(lead)].filter(Boolean).join(', ')}</p>
        </div>
        <button type="button" onClick={onOpen} className="pn-btn-ghost !h-10"><UserRound className="w-4 h-4" aria-hidden="true" /> Ficha</button>
      </div>
      {why && <p className="mt-4 font-semibold text-[var(--signal)] first-letter:uppercase">{why}</p>}
      {quote && !chat && <p className="mt-5 rounded-2xl bg-[var(--portal-surface-3)] px-5 py-4 text-lg leading-relaxed line-clamp-4">«{quote}»</p>}
      <dl className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-5">
        {facts.map((f) => <div key={f.label} className="min-w-0"><dt className="text-sm text-white/65">{f.label}</dt><dd className="mt-0.5 font-semibold break-words">{f.value}</dd></div>)}
      </dl>
      {note && kind !== 'responder' && <p className="mt-5 text-sm text-white/70"><span className="font-semibold">Última nota:</span> {note}</p>}
      {left !== null && left <= 3 && kind === 'contactar' && <p className="mt-2 text-sm font-semibold text-[var(--danger)]">{left <= 1 ? 'Si nadie le contacta, se descarta mañana' : `Si nadie le contacta, se descarta en ${left} días`}</p>}

      {chat && <div className="mt-6 pt-6 border-t border-[var(--portal-line)]"><WhatsAppThread leadId={lead.id} token={token} onChange={refetch} showModes={false} /></div>}
      {asking && (
        <div className="mt-7 [&_.pn-btn-ghost]:!h-12 [&_.pn-btn-ghost]:!px-5 [&_.pn-btn-ghost]:!text-[15px]">
          {kind === 'contactar' && <p className="mb-3 font-semibold">¿Cómo ha ido la llamada?</p>}
          <CallOutcome lead={lead} token={token} onDone={done} />
        </div>
      )}

      <div className="mt-7 flex flex-wrap items-center gap-2">
        {lead.phone && !chat && <button type="button" onClick={() => {
          if (canReplyInCrm(lead)) return setChat(true);
          window.open(whatsappUrl(lead.phone) || '', '_blank', 'noopener,noreferrer');
          setWrote(true);
        }} className={kind === 'contactar' ? 'inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer' : 'pn-btn-ghost !h-11 !px-5 !text-[15px]'}><MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp</button>}
        {lead.phone && <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} onClick={() => setAsking(true)} className="pn-btn-ghost !h-11 !px-5 !text-[15px]"><Phone className="w-4 h-4" aria-hidden="true" /> Llamar</a>}
        <button type="button" onClick={() => openGisella({ leadId: lead.id, ask: `Prepárame un WhatsApp para ${lead.name}` })} className="pn-btn-ghost !h-11 !px-5 !text-[15px]"><Sparkles className="w-4 h-4" aria-hidden="true" /> Que lo escriba Gisella</button>
        {kind === 'contactar' && (
          <MoreMenu
            className="!h-11"
            items={[
              ...(asking ? [] : [{ label: 'Apuntar cómo fue la llamada', onSelect: () => setAsking(true) }]),
              ...(lead.phone ? [{ label: 'Ya le he escrito por WhatsApp', onSelect: () => act({ action: 'whatsapp' }), disabled: busy }] : []),
              ...(lead.email ? [{ label: 'Ya le he escrito por email', onSelect: () => act({ action: 'email' }), disabled: busy }] : []),
              ...[1, 3, 7].map((d) => ({ label: d === 1 ? 'Dejar para mañana' : `Dejar para dentro de ${d} días`, onSelect: () => act({ action: 'snooze', days: d }), disabled: busy })),
            ]}
          />
        )}
        <span className="ml-auto flex gap-2">
          {hasNext && <button type="button" onClick={onLater} className="pn-btn-ghost !h-11 !px-5 !text-[15px]"><Clock className="w-4 h-4" aria-hidden="true" /> Luego</button>}
          {wrote && kind === 'contactar' && <button type="button" disabled={busy} onClick={() => act({ action: 'whatsapp' })} className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer">Ya le he escrito <ArrowRight className="w-4 h-4" aria-hidden="true" /></button>}
          {chat && kind !== 'apuntar' && <button type="button" onClick={onNext} className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer">{hasNext ? 'Siguiente' : 'Terminar'} <ArrowRight className="w-4 h-4" aria-hidden="true" /></button>}
        </span>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
    </>
  );
}
