'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarX, Mail, Phone, PhoneCall, Video } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { usePortalRoleContext } from '@/app/portal/context';
import { isPendingCall, useLeadsContext, upcomingCalls } from '@/app/portal/leads/context';
import type { Lead } from '@/app/portal/leads/context';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import { leadWaContext, statusMeta } from '@/components/portal/leadMeta';
import WhatsAppMenu from '@/components/portal/WhatsAppMenu';
import CallOutcome from '@/components/portal/CallOutcome';
import { EmptyState, Page, Skeleton, untilLabel } from '@/components/portal/ui';
import { callsToLog } from '@/lib/callLog';
import { addDays, callDayKey, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { cn } from '@/lib/utils';

type Tab = 'upcoming' | 'unmarked' | 'done' | 'cancelled';

const TABS: { value: Tab; label: string }[] = [
  { value: 'upcoming', label: 'Próximas' },
  { value: 'unmarked', label: 'Sin apuntar' },
  { value: 'done', label: 'Hechas' },
  { value: 'cancelled', label: 'Canceladas' },
];

function dayHeading(key: string, today: string): string {
  if (key === today) return 'Hoy';
  if (key === addDays(today, 1)) return 'Mañana';
  return formatCallDate(new Date(`${key}T12:00:00Z`), { withYear: key.slice(0, 4) !== today.slice(0, 4) });
}

const weekday = (key: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`)).replace('.', '');
const dayNum = (key: string) => key.slice(8).replace(/^0/, '');

export default function CallsPage() {
  const { session } = useAuth();
  const { role, loading: roleLoading } = usePortalRoleContext();
  const { leads, loading, refetch } = useLeadsContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [day, setDay] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!roleLoading && role !== 'agency') router.replace('/portal');
  }, [role, roleLoading, router]);

  const openParam = searchParams?.get('open');
  useEffect(() => {
    if (openParam) setSelectedId(openParam);
  }, [openParam]);

  const today = todayInBookingTz();

  const groups = useMemo(() => {
    const calls = leads.filter((l) => !!l.call_at);
    const upcoming = upcomingCalls(calls, now);
    const upcomingIds = new Set(upcoming.map((l) => l.id));
    const unmarked = callsToLog(calls, now);
    const unmarkedIds = new Set(unmarked.map((l) => l.id));
    const byTime = (asc: boolean) => (a: Lead, b: Lead) =>
      (new Date(a.call_at!).getTime() - new Date(b.call_at!).getTime()) * (asc ? 1 : -1);
    return {
      upcoming,
      unmarked,
      done: calls.filter((l) => l.status !== 'lost' && !upcomingIds.has(l.id) && !unmarkedIds.has(l.id)).sort(byTime(false)),
      cancelled: calls.filter((l) => l.status === 'lost').sort(byTime(false)),
    };
  }, [leads, now]);

  // Tira de 7 días con el número de llamadas de cada uno
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const key = addDays(today, i);
        return { key, count: groups.upcoming.filter((l) => callDayKey(l.call_at!) === key).length };
      }),
    [groups.upcoming, today]
  );

  const list = tab === 'upcoming' && day ? groups.upcoming.filter((l) => callDayKey(l.call_at!) === day) : groups[tab];
  const byDay = useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const l of list) {
      const k = callDayKey(l.call_at!);
      map.set(k, [...(map.get(k) || []), l]);
    }
    return Array.from(map.entries());
  }, [list]);

  const setStatus = async (lead: Lead, status: Lead['status']) => {
    if (!session?.access_token) return;
    setBusyId(lead.id);
    try {
      await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ status }),
      });
      await refetch();
    } finally {
      setBusyId(null);
    }
  };

  const cancel = (l: Lead) => {
    if (window.confirm(`¿Cancelar la llamada con ${l.name}? Pasará a Descartados.`)) setStatus(l, 'lost');
  };

  const closeModal = () => {
    setSelectedId(null);
    if (openParam) router.replace('/portal/calls');
  };

  if (role !== 'agency') return null;
  if (loading) {
    return (
      <Page title="Agenda" width="max-w-4xl">
        <Skeleton className="h-20" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </Page>
    );
  }

  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const totalCalls = leads.filter((l) => !!l.call_at).length;
  const nextId = groups.upcoming[0]?.id;

  return (
    <Page title="Agenda" subtitle={totalCalls > 0 ? 'Reservadas desde la web, la landing o por Gisella' : undefined} width="max-w-4xl">
      {/* Semana */}
      <div className="card-liquid rounded-3xl p-2.5 md:p-3 pn-in">
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Filtrar por día">
          {week.map((d) => {
            const active = tab === 'upcoming' && day === d.key;
            return (
              <button
                key={d.key}
                onClick={() => { setTab('upcoming'); setDay(active ? null : d.key); }}
                aria-pressed={active}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 rounded-2xl py-2 md:py-2.5 transition-all cursor-pointer border',
                  active ? 'bg-[var(--signal)] text-black border-transparent' : 'bg-white/[0.03] border-transparent hover:border-[var(--portal-line-strong)]'
                )}
              >
                <span className={cn('text-xs', active ? 'text-black/70' : 'text-white/45')}>{d.key === today ? 'Hoy' : weekday(d.key)}</span>
                <span className="text-lg font-semibold tabular-nums leading-none">{dayNum(d.key)}</span>
                <span className={cn('h-1.5 w-1.5 rounded-full mt-0.5', d.count > 0 ? (active ? 'bg-black' : 'bg-[var(--signal)]') : 'bg-transparent')} aria-hidden="true" />
                {d.count > 0 && <span className="sr-only">{d.count} llamadas</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="tablist" aria-label="Filtro de llamadas">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => { setTab(t.value); setDay(null); }}
            className="pn-chip"
          >
            {t.label}
            <span className={cn('tabular-nums', tab === t.value ? 'opacity-70' : t.value === 'unmarked' && groups.unmarked.length > 0 ? 'text-[var(--signal)]' : 'text-white/35')}>{groups[t.value].length}</span>
          </button>
        ))}
      </div>

      {tab === 'unmarked' && groups.unmarked.length > 0 && (
        <p className="text-xs text-white/45">Ya pasaron y nadie ha apuntado cómo fueron. Al elegir, se programa el siguiente contacto.</p>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={tab === 'cancelled' ? <CalendarX className="w-6 h-6" /> : <PhoneCall className="w-6 h-6" />}
          title={totalCalls === 0 ? 'Aún no hay llamadas' : 'Nada por aquí'}
          text={
            totalCalls === 0
              ? 'Cuando alguien agende una llamada desde tu web, la verás en esta agenda.'
              : tab === 'upcoming'
                ? day ? 'No hay llamadas ese día.' : 'No tienes llamadas próximas.'
                : 'No hay llamadas en esta categoría.'
          }
        />
      ) : (
        byDay.map(([d, items]) => (
          <section key={d}>
            <h2 className="pn-title mb-2.5 px-1">{dayHeading(d, today)}</h2>
            <ul className="space-y-2.5">
              {items.map((l, idx) => {
                const meta = statusMeta(l.status, 'call');
                const isNext = l.id === nextId;
                const started = new Date(l.call_at!).getTime() <= now;
                const askOutcome = tab === 'unmarked' || (tab === 'upcoming' && started);
                return (
                  <li
                    key={l.id}
                    className={cn('card-liquid rounded-3xl pn-in overflow-hidden', isNext && '!border-[var(--signal)]')}
                    style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-stretch">
                      <button onClick={() => setSelectedId(l.id)} className="flex-1 min-w-0 flex items-center gap-3 md:gap-5 p-4 md:p-5 text-left cursor-pointer">
                        <div className="w-[62px] shrink-0">
                          <div className="text-lg font-semibold tabular-nums leading-none">{formatCallTime(l.call_at!)}</div>
                          {tab === 'upcoming' && <div className={cn('text-[11px] mt-1.5', isNext ? 'text-[var(--signal)] font-semibold' : 'text-white/40')}>{untilLabel(l.call_at!, now)}</div>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm md:text-base font-semibold truncate">
                            {l.name}{l.company ? <span className="text-white/45 font-normal"> · {l.company}</span> : null}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-white/45 mt-1 min-w-0">
                            {l.phone && <span className="flex items-center gap-1 shrink-0"><Phone className="w-3 h-3" />{l.phone}</span>}
                            {l.email && <span className="hidden sm:flex items-center gap-1 truncate"><Mail className="w-3 h-3 shrink-0" />{l.email}</span>}
                          </div>
                          {l.answers?.needs?.length ? (
                            <div className="flex flex-wrap gap-1.5 mt-2.5">
                              {l.answers.needs.map((n) => <span key={n} className="pn-chip" style={{ fontSize: 11, padding: '2px 9px' }}>{n}</span>)}
                            </div>
                          ) : null}
                        </div>
                        {tab !== 'upcoming' && !isPendingCall(l) && (
                          <span className={cn('px-2.5 py-0.5 text-xs rounded-full inline-flex items-center gap-1.5 shrink-0', meta.badgeClass)}>
                            <span className={cn('w-1.5 h-1.5 rounded-full', meta.dotColor)} />
                            {meta.label}
                          </span>
                        )}
                      </button>

                      {(l.phone || tab === 'upcoming') && (
                        <div className="flex sm:flex-col sm:justify-center gap-1.5 px-4 pb-3 sm:p-3 sm:border-l border-white/10 shrink-0">
                          {l.phone && (
                            <div className="flex gap-1.5">
                              <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a ${l.name}`} className="w-10 h-10 rounded-xl border border-white/12 flex items-center justify-center hover:border-[var(--portal-line-strong)] hover:text-[var(--signal)]">
                                <Phone className="w-4 h-4" />
                              </a>
                              <WhatsAppMenu phone={l.phone} name={l.name} status={l.status} context={leadWaContext(l)} className="!w-10 !h-10 !rounded-xl border border-white/12" />
                              {l.answers?.meet?.url && (
                                <a href={l.answers.meet.url} target="_blank" rel="noreferrer" aria-label="Abrir Google Meet" title="Abrir Google Meet" className="w-10 h-10 rounded-xl border border-white/12 flex items-center justify-center text-[var(--signal)] hover:border-[var(--portal-line-strong)]">
                                  <Video className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          )}
                          {tab === 'upcoming' && !started && (
                            <button type="button" onClick={() => cancel(l)} disabled={busyId === l.id} className="pn-btn-ghost !h-9">Cancelar</button>
                          )}
                        </div>
                      )}
                    </div>
                    {askOutcome && (
                      <div className="px-4 md:px-5 py-3 border-t border-[var(--portal-line)] flex flex-wrap items-center gap-3">
                        <span className="text-sm text-white/65">¿Cómo fue?</span>
                        <CallOutcome lead={l} token={session?.access_token} onDone={refetch} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <LeadDetailModal lead={selected} onClose={closeModal} accessToken={session?.access_token} onChange={refetch} allLeads={leads} onOpenLead={setSelectedId} />
    </Page>
  );
}
