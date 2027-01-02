'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, ChevronLeft, ChevronRight, MessageCircle, Phone, UserRound, Video } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { usePortalRoleContext } from '@/app/portal/context';
import { useLeadsContext, type Lead } from '@/app/portal/leads/context';
import Avatar from '@/components/portal/Avatar';
import CallOutcome from '@/components/portal/CallOutcome';
import { LeadMessages } from '@/components/portal/OutboxComposer';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import Modal from '@/components/portal/Modal';
import { crm } from '@/components/portal/crmApi';
import WaButton from '@/components/portal/WaButton';
import { leadInterest } from '@/components/portal/leadMeta';
import { Page, Skeleton, untilLabel } from '@/components/portal/ui';
import { callDayKey, dayOfWeek, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { callsToLog, needsCallLog } from '@/lib/callLog';
import { hourSpan, lanes, madridHours, weekOf } from '@/lib/dayLine';
import { phoneFlag } from '@/lib/leadActions';
import { cn } from '@/lib/utils';

const HOUR = 64;
const fmt = (key: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-ES', { ...o, timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`)).replace('.', '');

/** La semana en un calendario: cada llamada en su día y su hora (de Madrid). En el móvil se ve un día cada vez. */
export default function CallsPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const { role, loading: roleLoading } = usePortalRoleContext();
  const { leads, cohorts, loading, refetch } = useLeadsContext();
  const router = useRouter();
  const openParam = useSearchParams()?.get('open');
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(() => todayInBookingTz());
  const [callId, setCallId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!roleLoading && role !== 'agency') router.replace('/portal');
  }, [role, roleLoading, router]);
  // /portal/calls?open=<id>: enlace de los avisos de Telegram y de Google Calendar
  useEffect(() => {
    if (openParam) setDetailId(openParam);
  }, [openParam]);

  const today = todayInBookingTz(new Date(now));
  const week = useMemo(() => weekOf(today, offset), [today, offset]);
  const calls = useMemo(() => leads.filter((l) => !!l.call_at && l.status !== 'lost'), [leads]);
  const byDay = useMemo(() => {
    const map = new Map<string, Lead[]>(week.map((d) => [d, []]));
    for (const l of calls) map.get(callDayKey(l.call_at!))?.push(l);
    return map;
  }, [calls, week]);
  const inWeek = week.flatMap((d) => byDay.get(d) || []);
  const { from, to } = hourSpan(inWeek.map((l) => madridHours(l.call_at!)));
  // El fin de semana solo ocupa sitio si hay algo
  const days = week.filter((d) => ![0, 6].includes(dayOfWeek(d)) || byDay.get(d)!.length > 0 || d === today);
  const shownDay = days.includes(day) ? day : days.find((d) => byDay.get(d)!.length > 0) || days[0];
  const toLog = callsToLog(calls, now).length;

  const move = (n: number) => {
    setOffset(n);
    if (n === 0) setDay(today);
  };

  if (role !== 'agency') return null;
  if (loading) return <Page title="Agenda"><Skeleton className="h-[520px]" /></Page>;

  const call = callId ? leads.find((l) => l.id === callId) || null : null;
  const detail = detailId ? leads.find((l) => l.id === detailId) || null : null;
  const range = `${fmt(week[0], { day: 'numeric', month: 'short' })} – ${fmt(week[6], { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <Page
      title="Agenda"
      subtitle={`${inWeek.length === 0 ? 'Sin llamadas' : inWeek.length === 1 ? '1 llamada' : `${inWeek.length} llamadas`} ${offset === 0 ? 'esta semana' : 'en esta semana'}`}
      actions={
        toLog > 0 ? (
          <Link href="/portal?foco=apuntar" className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full portal-cta text-sm">{toLog} por apuntar <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
        ) : undefined
      }
    >
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => move(offset - 1)} aria-label="Semana anterior" className="pn-btn-ghost !h-10 !min-w-10 !px-0"><ChevronLeft className="w-4 h-4" aria-hidden="true" /></button>
        <button type="button" onClick={() => move(offset + 1)} aria-label="Semana siguiente" className="pn-btn-ghost !h-10 !min-w-10 !px-0"><ChevronRight className="w-4 h-4" aria-hidden="true" /></button>
        <h2 className="ml-1 text-[15px] font-semibold tabular-nums" aria-live="polite">{range}</h2>
        {offset !== 0 && <button type="button" onClick={() => move(0)} className="pn-btn-ghost !h-10 ml-auto sm:ml-1">Hoy</button>}
      </div>

      {/* Móvil: elegir día */}
      <div className="md:hidden flex gap-1.5" role="group" aria-label="Día">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={d === shownDay} onClick={() => setDay(d)} className={cn('flex-1 min-h-14 rounded-xl flex flex-col items-center justify-center border cursor-pointer', d === shownDay ? 'bg-[var(--signal)] border-transparent text-[var(--signal-ink)]' : 'bg-[var(--portal-surface)] border-[var(--portal-line)]')}>
            <span className="text-xs">{d === today ? 'Hoy' : fmt(d, { weekday: 'short' })}</span>
            <span className="font-semibold tabular-nums">{fmt(d, { day: 'numeric' })}</span>
            <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', byDay.get(d)!.length > 0 && 'bg-current')} />
            {byDay.get(d)!.length > 0 && <span className="sr-only">{byDay.get(d)!.length} llamadas</span>}
          </button>
        ))}
      </div>

      <div className="card-liquid overflow-hidden">
        <div className="grid grid-cols-[52px_minmax(0,1fr)] md:grid-cols-[60px_repeat(var(--days),minmax(0,1fr))]" style={{ '--days': days.length } as React.CSSProperties}>
          <span className="hidden md:block border-b border-[var(--portal-line)]" />
          {days.map((d) => (
            <div key={d} className={cn('hidden md:flex items-baseline gap-2 px-3 py-3 border-b border-l border-[var(--portal-line)] text-sm', d === today ? 'text-[var(--signal)] font-semibold' : 'text-white/65')}>
              <span className="capitalize">{fmt(d, { weekday: 'long' })}</span><span className="tabular-nums">{fmt(d, { day: 'numeric' })}</span>
            </div>
          ))}
          <div className="relative" style={{ height: (to - from) * HOUR + 20 }} aria-hidden="true">
            {Array.from({ length: to - from }, (_, i) => <span key={i} className="absolute right-2.5 text-xs text-white/65 tabular-nums" style={{ top: i * HOUR + 4 }}>{from + i}:00</span>)}
          </div>
          {days.map((d) => (
            <DayColumn key={d} calls={byDay.get(d)!} from={from} to={to} now={now} isToday={d === today} onPick={setCallId} label={formatCallDate(new Date(`${d}T12:00:00Z`))} className={d === shownDay ? '' : 'hidden md:block'} />
          ))}
        </div>
      </div>
      <p className="text-sm text-white/65">Horas de Madrid. Dónde se reservan y con qué horario, en <Link href="/portal/calls/horario" className="text-[var(--signal)] font-medium">Mi horario</Link>.</p>

      {call && (
        <CallSheet
          lead={call}
          now={now}
          token={token}
          onClose={() => setCallId(null)}
          onDetail={() => { setCallId(null); setDetailId(call.id); }}
          onSent={refetch}
          onChanged={async () => { await refetch(); setCallId(null); }}
        />
      )}
      <LeadDetailModal
        lead={detail}
        onClose={() => { setDetailId(null); if (openParam) router.replace('/portal/calls'); }}
        accessToken={token}
        onChange={refetch}
        allLeads={leads}
        onOpenLead={setDetailId}
        cohorts={cohorts}
      />
    </Page>
  );
}

function DayColumn({ calls, from, to, now, isToday, onPick, label, className }: { calls: Lead[]; from: number; to: number; now: number; isToday: boolean; onPick: (id: string) => void; label: string; className?: string }) {
  const at = calls.map((l) => madridHours(l.call_at!));
  // La tarjeta es más alta que la media hora real para que se lea: si dos se pisan, se reparten el ancho
  const { lane, count } = lanes(at, 0.8);
  const cur = madridHours(now);
  return (
    <div role="group" aria-label={label} className={cn('relative border-l border-[var(--portal-line)]', isToday && 'bg-[var(--signal)]/[0.04]', className)} style={{ height: (to - from) * HOUR + 20 }}>
      {Array.from({ length: to - from }, (_, i) => <span key={i} aria-hidden="true" className="absolute inset-x-0 border-t border-[var(--portal-line)]" style={{ top: i * HOUR + 12 }} />)}
      {isToday && cur >= from && cur <= to && <span aria-hidden="true" className="absolute inset-x-0 h-0.5 bg-[var(--signal)]" style={{ top: (cur - from) * HOUR + 11 }} />}
      {calls.map((l, i) => {
        const past = Date.parse(l.call_at!) + 30 * 60000 < now;
        const pending = needsCallLog(l, now);
        const parts = at.some((h, j) => j !== i && Math.abs(h - at[i]) < 0.8) ? count : 1;
        return (
          <button
            key={l.id}
            type="button"
            onClick={() => onPick(l.id)}
            className={cn('absolute z-10 rounded-lg px-2 py-1 text-left overflow-hidden cursor-pointer border', !past ? 'bg-[var(--signal)] border-transparent text-[var(--signal-ink)]' : pending ? 'bg-[var(--portal-surface)] border-[var(--signal)] text-[var(--signal)]' : 'bg-[var(--portal-surface-3)] border-transparent text-white/70')}
            style={{ top: (at[i] - from) * HOUR + 13, height: HOUR * 0.76, left: `calc(${parts === 1 ? 0 : (lane[i] / parts) * 100}% + 3px)`, width: `calc(${100 / parts}% - 6px)` }}
          >
            <span className="block text-[13px] font-semibold leading-tight truncate">{l.name}</span>
            <span className="block text-xs tabular-nums truncate">{formatCallTime(l.call_at!)}{pending ? ' · sin apuntar' : past ? ' · hecha' : ''}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Lo que hace falta de una llamada, sin abrir la ficha entera: hablar, apuntar cómo fue o cancelarla. */
function CallSheet({ lead: l, now, token, onClose, onDetail, onSent, onChanged }: { lead: Lead; now: number; token?: string; onClose: () => void; onDetail: () => void; onSent: () => void | Promise<void>; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const at = Date.parse(l.call_at!);
  const started = at <= now;
  const logged = !!l.last_contact_at && Date.parse(l.last_contact_at) > at;
  const cancel = async () => {
    if (!window.confirm(`¿Cancelar la llamada con ${l.name}? Pasará a Descartados.`)) return;
    setBusy(true);
    try {
      await crm(token, `/api/leads/${l.id}`, { method: 'PATCH', body: { status: 'lost' } });
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cancelar');
      setBusy(false);
    }
  };
  return (
    <Modal title={`${formatCallDate(l.call_at!)}, ${formatCallTime(l.call_at!)}`} onClose={onClose}>
      <div className="flex items-center gap-4">
        <Avatar name={l.name} on size={52} />
        <div className="min-w-0">
          <p className="text-xl font-semibold break-words">{phoneFlag(l.phone)} {l.name}</p>
          <p className="text-sm text-white/65">{[leadInterest(l), !started && untilLabel(l.call_at!, now)].filter(Boolean).join(', ')}</p>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {l.answers?.meet?.url && <a href={l.answers.meet.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 h-11 px-5 rounded-full portal-cta text-sm"><Video className="w-4 h-4" aria-hidden="true" /> {l.answers.meet.url.startsWith('https://meet.google.com/') ? 'Entrar a Meet' : 'Entrar a la videollamada'}</a>}
        {l.phone && <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} className="pn-btn-ghost !h-11"><Phone className="w-4 h-4" aria-hidden="true" /> {l.phone}</a>}
        {l.phone && <WaButton lead={l} leadId={l.id} phone={l.phone} name={l.name} className="pn-btn-ghost !h-11"><MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp</WaButton>}
        <button type="button" onClick={onDetail} className="pn-btn-ghost !h-11"><UserRound className="w-4 h-4" aria-hidden="true" /> Ficha</button>
      </div>
      {started && !logged && !['enrolled', 'paid'].includes(l.status) && (
        <div className="mt-6 pt-5 border-t border-[var(--portal-line)]">
          <p className="mb-3 font-semibold">¿Cómo fue?</p>
          <CallOutcome lead={l} token={token} onDone={onChanged} />
        </div>
      )}
      <div className="mt-6 pt-5 border-t border-[var(--portal-line)]"><LeadMessages leadId={l.id} token={token} onSent={onSent} /></div>
      {!started && <button type="button" disabled={busy} onClick={cancel} className="mt-6 min-h-10 text-sm font-medium text-[var(--danger)] cursor-pointer disabled:opacity-50">Cancelar esta llamada</button>}
      {error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
    </Modal>
  );
}
