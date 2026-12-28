'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Bot, CheckCircle2, GraduationCap, Inbox, MessageCircle, Phone, PhoneCall } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCallTime, callDayKey, todayInBookingTz, addDays } from '@/lib/booking';
import { useLeadsContext, upcomingCalls, isPendingCall } from '@/app/portal/leads/context';
import type { Lead } from '@/app/portal/leads/context';
import { leadChannel, leadOrigin, statusMeta, timeAgo } from '@/components/portal/leadMeta';
import { dueToday, handoffs } from '@/components/portal/TodayQueue';
import { TOMAS_CHATS, conversationState, lastPreview } from '@/lib/conversation';
import { PIPELINE, passRate } from '@/lib/admissions';
import { campaignFunnel, enrolledCount, goalProgress, originBreakdown, tomasStats } from '@/lib/dashboard';
import { GOAL_END } from '@/lib/dailyReport';
import { phoneFlag } from '@/lib/leadActions';
import { CountUp, EmptyState, Page, Panel, Skeleton, untilLabel } from '@/components/portal/ui';
import ActivityChart from './ActivityChart';

const greeting = () => {
  const hour = Number(new Intl.DateTimeFormat('es-ES', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' }).format(new Date()));
  return hour < 13 ? 'Buenos días' : hour < 21 ? 'Buenas tardes' : 'Buenas noches';
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const firstNames = (rows: Lead[], max = 3) => {
  const names = rows.slice(0, max).map((l) => l.name.split(' ')[0]);
  return rows.length > max ? `${names.join(', ')} y ${rows.length - max} más` : names.join(', ').replace(/, ([^,]*)$/, ' y $1');
};

/** Lo que ha pasado últimamente, mezclando matrículas, mensajes de WhatsApp, llamadas y leads nuevos. */
type FeedEvent = { id: string; at: string; icon: React.ReactNode; title: string; sub: string; href: string; tone?: 'win' | 'signal' };
function feedOf(leads: Lead[]): FeedEvent[] {
  const ev: FeedEvent[] = [];
  for (const l of leads) {
    if (l.status === 'enrolled' || l.status === 'paid') {
      ev.push({ id: `${l.id}-won`, at: l.updated_at || l.created_at, icon: <GraduationCap className="w-4 h-4" />, title: `${l.name} ${l.status === 'paid' ? 'ha pagado la matrícula' : 'se ha matriculado'}`, sub: l.answers?.needs?.[0] || 'Matrícula', href: `/portal/leads?open=${l.id}`, tone: 'win' });
    }
    if (l.wa_last?.direction === 'in') {
      const st = conversationState(l);
      ev.push({ id: `${l.id}-wa`, at: l.wa_last.created_at, icon: <MessageCircle className="w-4 h-4" />, title: st === 'needs_team' ? `${l.name} te espera en WhatsApp` : `${l.name} ha contestado por WhatsApp`, sub: `«${lastPreview(l)}»`, href: `/portal/conversaciones?lead=${l.id}`, tone: st === 'needs_team' ? 'signal' : undefined });
    }
    ev.push(
      l.call_at
        ? { id: `${l.id}-call`, at: l.created_at, icon: <PhoneCall className="w-4 h-4" />, title: `${l.name} reservó una llamada`, sub: `${new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }).format(new Date(l.call_at))} · ${formatCallTime(l.call_at)}`, href: `/portal/calls?open=${l.id}` }
        : { id: `${l.id}-new`, at: l.created_at, icon: <Inbox className="w-4 h-4" />, title: `Nuevo lead: ${l.name}`, sub: [l.answers?.needs?.[0], leadOrigin(l)].filter(Boolean).join(' · ') || 'Lead', href: `/portal/leads?open=${l.id}` },
    );
  }
  return ev.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7);
}

export default function AdminDashboard() {
  const { leads, loading } = useLeadsContext();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const s = useMemo(() => {
    const today = todayInBookingTz();
    const upcoming = upcomingCalls(leads, now);
    const passed = handoffs(leads, new Date(now));
    const due = dueToday(leads, new Date(now));
    const unmarked = leads.filter((l) => isPendingCall(l) && new Date(l.call_at!).getTime() + 30 * 60000 < now);
    const won = enrolledCount(leads);
    const stageCounts = Object.fromEntries(PIPELINE.map((p) => [p.status, 0])) as Record<string, number>;
    for (const l of leads) if (l.status in stageCounts) stageCounts[l.status] += 1;
    return {
      upcoming,
      todayCalls: upcoming.filter((l) => callDayKey(l.call_at!) === today),
      weekCalls: upcoming.filter((l) => callDayKey(l.call_at!) <= addDays(today, 7)).length,
      passed,
      due,
      unmarked,
      goal: goalProgress(won, now),
      funnel: campaignFunnel(leads),
      tomas: tomasStats(leads, now),
      origins: originBreakdown(leads, (l) => leadOrigin(l) || leadChannel(l).label, 14, now),
      stageCounts,
      open: leads.filter((l) => !['lost', 'enrolled', 'paid'].includes(l.status)).length,
      feed: feedOf(leads),
    };
  }, [leads, now]);

  const todayLabel = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }).format(new Date());

  if (loading) {
    return (
      <Page title="Resumen" subtitle={todayLabel}>
        <Skeleton className="h-56" />
        <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </Page>
    );
  }

  const g = s.goal;
  const endLabel = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(GOAL_END));
  const paceText =
    g.pace === 'done' ? 'Objetivo conseguido.'
    : g.pace === 'behind' ? `A estas alturas tocarían ${g.expected}. Hacen falta unas ${String(g.perWeek).replace('.', ',')} por semana.`
    : g.pace === 'ahead' ? `Vais por delante: tocarían ${g.expected}. Con ${String(g.perWeek).replace('.', ',')} por semana se llega.`
    : `Vais al ritmo. Con ${String(g.perWeek).replace('.', ',')} por semana se llega.`;

  // Lo que hay que hacer ahora, en orden de urgencia
  const todos: { key: string; n: number; title: string; who: string; href: string; cta: string; hot?: boolean }[] = [
    { key: 'handoff', n: s.passed.length, title: TOMAS_CHATS ? (s.passed.length === 1 ? 'conversación que Gisella te ha pasado' : 'conversaciones que Gisella te ha pasado') : s.passed.length === 1 ? 'persona espera tu respuesta en WhatsApp' : 'personas esperan tu respuesta en WhatsApp', who: firstNames(s.passed), href: s.passed[0] ? `/portal/conversaciones?lead=${s.passed[0].id}` : '/portal/conversaciones', cta: 'Responder', hot: true },
    { key: 'calls', n: s.todayCalls.length, title: s.todayCalls.length === 1 ? 'llamada hoy' : 'llamadas hoy', who: s.todayCalls.map((l) => `${l.name.split(' ')[0]} ${formatCallTime(l.call_at!)}`).join(' · '), href: '/portal/calls', cta: 'Ver agenda' },
    { key: 'due', n: s.due.length, title: s.due.length === 1 ? 'lead que te toca contactar' : 'leads que te toca contactar', who: firstNames(s.due), href: '/portal/leads?vista=hoy', cta: 'Empezar' },
    { key: 'unmarked', n: s.unmarked.length, title: s.unmarked.length === 1 ? 'llamada pasada sin apuntar cómo fue' : 'llamadas pasadas sin apuntar cómo fueron', who: firstNames(s.unmarked), href: '/portal/calls', cta: 'Apuntar' },
  ].filter((t) => t.n > 0);

  const f = s.funnel;
  const maxStage = Math.max(1, ...Object.values(s.stageCounts));
  const replyRate = s.tomas.written ? Math.round((s.tomas.replied / s.tomas.written) * 100) : null;

  return (
    <Page title="Resumen" subtitle={`${greeting()} · ${todayLabel}`}>
      {/* Objetivo de la campaña: lo primero que se mira */}
      <section className="pn-hero p-5 md:p-7 pn-in" aria-labelledby="goal-title">
        <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <div className="min-w-0">
            <p id="goal-title" className="pn-title">Objetivo Máster BIM · hasta el {endLabel}</p>
            <p className="mt-2 flex items-baseline gap-3">
              <span className="text-5xl md:text-6xl font-semibold tracking-tight tabular-nums leading-none"><CountUp value={g.enrolled} /></span>
              <span className="text-lg text-white/55">de {g.goal} matrículas</span>
            </p>
            <div className="mt-5 pn-goal-track" role="img" aria-label={`${g.enrolled} de ${g.goal} matrículas; a estas alturas tocarían ${g.expected}`}>
              <div className="pn-goal-fill" style={{ width: `${Math.min(100, (g.enrolled / g.goal) * 100)}%` }} />
              {g.pace !== 'done' && <div className="pn-goal-mark" style={{ left: `calc(${g.elapsed * 100}% - 1px)` }} title={`Hoy tocarían ${g.expected}`} />}
            </div>
            <div className="mt-2 flex justify-between text-xs text-white/50 tabular-nums">
              <span>{g.daysLeft > 0 ? `Quedan ${plural(g.daysLeft, 'día', 'días')}` : 'Plazo terminado'}</span>
              {g.pace !== 'done' && <span>La raya marca dónde tocaría ir hoy</span>}
            </div>
            <p className={cn('mt-3 text-sm', g.pace === 'behind' ? 'text-[var(--danger)] font-medium' : 'text-white/70')}>{paceText}</p>
          </div>

          {/* Del lead a la matrícula, desde que empezó la campaña */}
          <div className="min-w-0">
            <p className="pn-title mb-3">Desde el 2 de diciembre</p>
            <ol className="grid grid-cols-3 rounded-2xl border border-[var(--portal-line)] overflow-hidden">
              {[
                { label: 'Leads', v: f.leads, rate: null },
                { label: 'Llegan a llamada', v: f.call, rate: passRate(f.leads, f.call) },
                { label: 'Matrículas', v: f.enrolled, rate: passRate(f.call, f.enrolled) },
              ].map((step, i) => (
                <li key={step.label} className={cn('p-3 md:p-4 min-w-0', i > 0 && 'border-l border-[var(--portal-line)]')}>
                  <span className="block text-2xl md:text-3xl font-semibold tabular-nums leading-none">{step.v}</span>
                  <span className="block mt-1.5 text-xs text-white/60 leading-snug">{step.label}</span>
                  {step.rate !== null && <span className="block mt-1 text-[11px] text-white/45 tabular-nums">{step.rate}% del paso anterior</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Para hacer ahora */}
        <Panel title="Para hacer ahora" delay={60}>
          {todos.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--portal-line)] px-4 py-4 text-sm text-white/65">
              <CheckCircle2 className="w-5 h-5 text-[var(--signal)] shrink-0" aria-hidden="true" /> Todo al día.{TOMAS_CHATS && ' Gisella sigue con sus conversaciones.'}
            </div>
          ) : (
            <ul className="space-y-2">
              {todos.map((t) => (
                <li key={t.key}>
                  <Link
                    href={t.href}
                    className={cn(
                      'group flex items-center gap-4 rounded-2xl border px-4 py-3 transition-colors',
                      t.hot ? 'border-[var(--signal)]/45 bg-[var(--signal)]/[0.06] hover:bg-[var(--signal)]/[0.1]' : 'border-[var(--portal-line)] hover:border-[var(--portal-line-strong)]',
                    )}
                  >
                    <span className={cn('text-2xl font-semibold tabular-nums w-8 text-center shrink-0', t.hot && 'text-[var(--signal)]')}>{t.n}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.title}</span>
                      {t.who && <span className="block text-xs text-white/55 truncate mt-0.5">{t.who}</span>}
                    </span>
                    <span className={cn('shrink-0 inline-flex items-center gap-1 text-xs font-semibold', t.hot ? 'text-[var(--signal)]' : 'text-white/60 group-hover:text-[var(--signal)]')}>
                      {t.cta} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Gisella */}
        <Panel title={TOMAS_CHATS ? 'Gisella por WhatsApp' : 'WhatsApp'} action={{ label: 'Conversaciones', href: '/portal/conversaciones' }} delay={120}>
          {TOMAS_CHATS && (
          <div className="flex items-baseline gap-2">
            <Bot className="w-5 h-5 text-[var(--signal)] self-center" aria-hidden="true" />
            <span className="text-3xl font-semibold tabular-nums leading-none">{s.tomas.talking}</span>
            <span className="text-sm text-white/55">{s.tomas.talking === 1 ? 'conversación abierta' : 'conversaciones abiertas'}</span>
          </div>
          )}
          <dl className="mt-4 divide-y divide-[var(--portal-line)] text-sm">
            {TOMAS_CHATS && (
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-white/60">Esperan su primer mensaje</dt>
              <dd className="font-semibold tabular-nums">{s.tomas.awaiting}</dd>
            </div>
            )}
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-white/60">{TOMAS_CHATS ? 'Te ha pasado a ti' : 'Esperan tu respuesta'}</dt>
              <dd className={cn('font-semibold tabular-nums', s.tomas.handedOff > 0 && 'text-[var(--signal)]')}>{s.tomas.handedOff}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-white/60">Han contestado por WhatsApp</dt>
              <dd className="font-semibold tabular-nums">
                {s.tomas.replied} de {s.tomas.written}
                {replyRate !== null && <span className="ml-1.5 font-normal text-white/45">{replyRate}%</span>}
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Dónde está cada lead ahora */}
        <Panel title={`Dónde está cada lead · ${s.open} abiertos`} action={{ label: 'Ver proceso', href: '/portal/timeline' }} delay={180}>
          <ul className="space-y-2.5">
            {PIPELINE.map((p) => {
              const n = s.stageCounts[p.status] || 0;
              return (
                <li key={p.status}>
                  <Link href={`/portal/timeline#paso-${p.status}`} className="group grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3 text-sm">
                    <span className="flex items-center gap-2 text-white/75 group-hover:text-[var(--signal)] truncate">
                      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', statusMeta(p.status).dotColor)} aria-hidden="true" />
                      {p.label}
                    </span>
                    <span className="h-2 rounded-full bg-[var(--portal-surface-2)] overflow-hidden" aria-hidden="true">
                      <span className="block h-full rounded-full bg-[var(--signal)]/70 group-hover:bg-[var(--signal)] transition-[width] duration-700" style={{ width: `${n ? Math.max(4, (n / maxStage) * 100) : 0}%` }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums">{n}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>

        {/* Entrada de leads */}
        <Panel title="Leads que entran · 14 días" delay={240}>
          <ActivityChart leads={leads} />
          {s.origins.length > 0 && (
            <ul className="mt-5 space-y-1.5 text-sm">
              {s.origins.map((o) => (
                <li key={o.label} className="flex justify-between gap-3">
                  <span className="text-white/65 truncate">{o.label}</span>
                  <span className="font-semibold tabular-nums">{o.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Actividad */}
        <Panel title="Últimos movimientos" action={{ label: 'Ver leads', href: '/portal/leads?vista=todos' }} delay={300}>
          {s.feed.length === 0 ? (
            <EmptyState icon={<Inbox className="w-6 h-6" />} title="Todavía no hay actividad" text="Leads, mensajes y matrículas aparecerán aquí." />
          ) : (
            <ul className="-mx-2">
              {s.feed.map((e) => (
                <li key={e.id}>
                  <Link href={e.href} className="pn-row flex items-center gap-3 rounded-xl px-2 py-2.5 group">
                    <span
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                        e.tone === 'win' ? 'bg-green-400/12 text-green-500' : e.tone === 'signal' ? 'bg-[var(--signal)] text-[var(--signal-ink)]' : 'bg-[var(--portal-surface-2)] text-white/60',
                      )}
                    >
                      {e.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium truncate group-hover:text-[var(--signal)] transition-colors">{e.title}</span>
                      <span className="block text-xs text-white/50 truncate">{e.sub}</span>
                    </span>
                    <span className="text-[11px] text-white/45 shrink-0 hidden sm:block">{timeAgo(e.at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Próximas llamadas */}
        <Panel title={`Próximas llamadas${s.weekCalls ? ` · ${s.weekCalls} esta semana` : ''}`} action={{ label: 'Agenda', href: '/portal/calls' }} delay={360}>
          {s.upcoming.length === 0 ? (
            <p className="text-sm text-white/55">No hay llamadas agendadas. Cuando alguien reserve desde la web, aparecerá aquí.</p>
          ) : (
            <ul className="-mx-2">
              {s.upcoming.slice(0, 5).map((l) => (
                <li key={l.id} className="flex items-center gap-2">
                  <Link href={`/portal/calls?open=${l.id}`} className="pn-row flex-1 min-w-0 flex items-center gap-3 rounded-xl px-2 py-2.5 group">
                    <span className="w-12 shrink-0 text-center">
                      <span className="block text-sm font-semibold tabular-nums">{formatCallTime(l.call_at!)}</span>
                      <span className="block text-[11px] text-white/45">
                        {callDayKey(l.call_at!) === todayInBookingTz() ? 'hoy' : new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(l.call_at!)).replace('.', '')}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-medium truncate group-hover:text-[var(--signal)] transition-colors">
                        <span aria-hidden="true">{phoneFlag(l.phone)}</span>
                        {l.name}
                      </span>
                      <span className="block text-xs text-white/50">{untilLabel(l.call_at!, now)}</span>
                    </span>
                  </Link>
                  {l.phone && (
                    <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a ${l.name}`} title="Llamar" className="pn-btn-ghost !px-0 shrink-0">
                      <Phone className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          {s.upcoming.length > 5 && (
            <Link href="/portal/calls" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--signal)]">
              Ver las {s.upcoming.length} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}
        </Panel>
      </div>
    </Page>
  );
}
