'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, upcomingCalls } from '@/app/portal/leads/context';
import Avatar from '@/components/portal/Avatar';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import { Page, Skeleton } from '@/components/portal/ui';
import { callDayKey, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { callsToLog } from '@/lib/callLog';
import { WA_API } from '@/lib/conversation';
import { campaignFunnel, enrolledCount, goalProgress } from '@/lib/dashboard';
import { dueToday, handoffs } from '@/lib/todayWork';
import { cn } from '@/lib/utils';
import DayLine from './DayLine';
import Focus, { FOCUS_TITLE, type FocusItem, type FocusKind } from './Focus';
import { useOutbox } from './useOutbox';
import { useStudentTodos } from './useStudentTodos';

const TILES: { kind: FocusKind; one: string; many: string; cta: string }[] = [
  ...(WA_API ? [{ kind: 'responder' as const, one: 'Espera respuesta', many: 'Esperan respuesta', cta: 'Responder' }] : []),
  { kind: 'enviar', one: 'Mensaje por enviar', many: 'Mensajes por enviar', cta: 'Revisar' },
  { kind: 'apuntar', one: 'Llamada por apuntar', many: 'Llamadas por apuntar', cta: 'Apuntar' },
  { kind: 'contactar', one: 'Por contactar', many: 'Por contactar', cta: 'Empezar' },
  { kind: 'alumnos', one: 'Alumno te necesita', many: 'Alumnos te necesitan', cta: 'Revisar' },
];

/** La portada: el día en una línea y lo pendiente en bloques. Cada bloque abre sus personas de una en una (?foco=…). */
export default function Today() {
  const { session } = useAuth();
  const token = session?.access_token;
  const router = useRouter();
  const foco = useSearchParams()?.get('foco');
  const { leads, cohorts, loading, refetch } = useLeadsContext();
  const students = useStudentTodos(token);
  const outbox = useOutbox(token);
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const s = useMemo(() => {
    const today = todayInBookingTz(new Date(now));
    const at = new Date(now);
    const waiting = handoffs(leads, at);
    const toLog = callsToLog(leads, now);
    const calls = leads.filter((l) => l.call_at && l.status !== 'lost' && callDayKey(l.call_at) === today).sort((a, b) => a.call_at!.localeCompare(b.call_at!));
    const upcoming = upcomingCalls(leads, now);
    // Cada persona sale en un solo bloque, el más urgente
    const seen = new Set([...waiting, ...toLog, ...upcoming.filter((l) => callDayKey(l.call_at!) === today)].map((l) => l.id));
    const item = (l: (typeof leads)[number]): FocusItem => ({ id: l.id, name: l.name, lead: l });
    for (const i of outbox.items) if (i.leadId) seen.add(i.leadId);
    const waitingIds = new Set(waiting.map((l) => l.id));
    return {
      calls,
      next: upcoming.find((l) => callDayKey(l.call_at!) !== today),
      items: {
        responder: waiting.map(item),
        enviar: outbox.items.map((i): FocusItem => ({ id: i.id, name: i.name, send: i })),
        apuntar: toLog.filter((l) => !waitingIds.has(l.id)).map(item),
        contactar: dueToday(leads, at).filter((l) => !seen.has(l.id)).map(item),
        alumnos: students.todos.map((t): FocusItem => ({ id: t.id, name: t.name, todo: t })),
      } satisfies Record<FocusKind, FocusItem[]>,
      goal: goalProgress(enrolledCount(leads), now),
      funnel: campaignFunnel(leads),
    };
  }, [leads, now, students.todos, outbox.items]);

  const date = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }).format(new Date(now));
  if (loading) {
    return (
      <Page title="Tu día" subtitle={date}>
        <Skeleton className="h-48" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">{TILES.map((t) => <Skeleton key={t.kind} className="h-44" />)}</div>
      </Page>
    );
  }

  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const modal = <LeadDetailModal lead={selected} onClose={() => setSelectedId(null)} accessToken={token} onChange={refetch} allLeads={leads} onOpenLead={setSelectedId} cohorts={cohorts} />;

  const kind = TILES.find((t) => t.kind === foco)?.kind;
  if (kind && (kind !== 'alumnos' || students.ready) && (kind !== 'enviar' || outbox.ready)) {
    return (
      <Page title={FOCUS_TITLE[kind]} width="max-w-5xl">
        <Focus key={kind} kind={kind} items={s.items[kind]} templates={outbox.templates} leads={leads} token={token} refetch={kind === 'enviar' ? async () => { await Promise.all([refetch(), outbox.reload()]); } : refetch} onOpen={setSelectedId} onExit={() => router.push('/portal')} />
        {modal}
      </Page>
    );
  }

  const total = TILES.reduce((n, t) => n + s.items[t.kind].length, 0);
  const first = TILES.find((t) => s.items[t.kind].length > 0)?.kind;
  const g = s.goal;
  const summary = `${s.calls.length === 0 ? 'sin llamadas' : s.calls.length === 1 ? '1 llamada' : `${s.calls.length} llamadas`} y ${total === 0 ? 'nada pendiente' : total === 1 ? '1 cosa pendiente' : `${total} cosas pendientes`}`;

  return (
    <Page title="Tu día" subtitle={`${date}, ${summary}`}>
      {s.calls.length > 0 ? (
        <DayLine calls={s.calls} now={now} onOpen={setSelectedId} />
      ) : (
        <div className="card-liquid px-5 md:px-6 py-5 flex flex-wrap items-center justify-between gap-3">
          <p><span className="font-semibold">Hoy no tienes llamadas.</span> <span className="text-white/65">{s.next ? `La próxima es con ${s.next.name}, ${formatCallDate(s.next.call_at!).toLowerCase()} a las ${formatCallTime(s.next.call_at!)}.` : 'Tampoco hay ninguna reservada para los próximos días.'}</span></p>
          <Link href="/portal/calls" className="pn-btn-ghost !h-10">Ver la semana</Link>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-fr gap-3 md:gap-5">
        {TILES.map((t) => {
          const rows = s.items[t.kind];
          const hot = t.kind === first;
          const body = (
            <>
              <span className={cn('text-4xl md:text-5xl font-semibold tabular-nums leading-none', rows.length === 0 && 'text-white/40')}>{rows.length}</span>
              <span className={cn('mt-2.5 block font-medium leading-snug', rows.length === 0 && 'text-white/65')}>{rows.length === 1 ? t.one : t.many}</span>
              <span className="mt-auto pt-6 flex flex-wrap items-center justify-between gap-3">
                <span className="flex">{rows.slice(0, 3).map((r) => <span key={r.id} className="-mr-2 rounded-full bg-[var(--portal-surface)]"><Avatar name={r.name} size={36} /></span>)}</span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold">{rows.length === 0 ? <span className="font-normal text-white/65">Al día</span> : <>{t.cta} <ArrowRight className="w-4 h-4" aria-hidden="true" /></>}</span>
              </span>
            </>
          );
          const cls = 'card-liquid min-h-[180px] p-4 md:p-6 flex flex-col';
          return rows.length === 0 ? <div key={t.kind} className={cls}>{body}</div> : <Link key={t.kind} href={`/portal?foco=${t.kind}`} className={cn(cls, hot && 'pn-tile-hot')}>{body}</Link>;
        })}
      </div>
      {outbox.failed && <p role="alert" className="text-sm text-[var(--danger)]">No se han podido mirar todos los mensajes por enviar. Recarga la página.</p>}
      {students.failed && <p role="alert" className="text-sm text-[var(--danger)]">No se han podido cargar todos los pendientes de alumnos. Míralos en Alumnos.</p>}

      <section className="grid gap-5 md:grid-cols-[minmax(0,1.3fr)_repeat(2,auto)] md:gap-10 md:items-end pt-2" aria-label="Cómo va el máster">
        <div>
          <p><span className="text-2xl font-semibold tabular-nums">{g.enrolled}</span> <span className="text-white/65">de {g.goal} matrículas del BIM, {g.daysLeft > 0 ? `quedan ${g.daysLeft} días` : 'plazo terminado'}</span></p>
          <div className="mt-3 pn-goal-track" role="img" aria-label={`${g.enrolled} de ${g.goal} matrículas. Hoy tocarían ${g.expected}.`}>
            <div className="pn-goal-fill" style={{ width: `${Math.min(100, (g.enrolled / g.goal) * 100)}%` }} />
            {g.pace !== 'done' && <div className="pn-goal-mark" style={{ left: `calc(${g.elapsed * 100}% - 1px)` }} />}
          </div>
          {g.pace !== 'done' && <p className="mt-2.5 text-sm text-white/65">La raya marca hoy: tocarían {g.expected}.</p>}
        </div>
        {[['Leads desde el 2 de diciembre', s.funnel.leads], ['Han llegado a la llamada', s.funnel.call]].map(([label, n]) => (
          <p key={label} className="flex md:block items-baseline justify-between gap-3 md:max-w-[130px]"><span className="md:block text-2xl font-semibold tabular-nums order-2">{n}</span><span className="text-sm text-white/65">{label}</span></p>
        ))}
      </section>
      {modal}
    </Page>
  );
}
