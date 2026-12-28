'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Phone, Video } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, upcomingCalls, type Lead } from '@/app/portal/leads/context';
import { callDayKey, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { callsToLog } from '@/lib/callLog';
import { conversationState, lastPreview } from '@/lib/conversation';
import { campaignFunnel, enrolledCount, goalProgress } from '@/lib/dashboard';
import { phoneFlag } from '@/lib/leadActions';
import { leadInterest } from '@/components/portal/leadMeta';
import CallOutcome from '@/components/portal/CallOutcome';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import TodayQueue, { dueToday, handoffs, waitedFor } from '@/components/portal/TodayQueue';
import { Page, Skeleton, untilLabel } from '@/components/portal/ui';
import { useStudentTodos } from './useStudentTodos';

function Group({ title, count, note, children }: { title: string; count: number; note?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline gap-2">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <span className="text-sm text-white/55 tabular-nums">{count}</span>
      </div>
      {note && <p className="-mt-1 mb-2.5 text-sm text-white/60">{note}</p>}
      {children}
    </section>
  );
}

const List = ({ children }: { children: React.ReactNode }) => <ul className="card-liquid divide-y divide-[var(--portal-line)]">{children}</ul>;

function Person({ lead, sub, onOpen }: { lead: Lead; sub: string; onOpen: (id: string) => void }) {
  return (
    <button type="button" onClick={() => onOpen(lead.id)} className="flex-1 min-w-0 text-left cursor-pointer">
      <span className="flex items-center gap-2 text-[15px] font-semibold">
        <span aria-hidden="true">{phoneFlag(lead.phone)}</span>
        <span className="truncate">{lead.name}</span>
      </span>
      <span className="block mt-0.5 text-sm text-white/60 truncate">{sub}</span>
    </button>
  );
}

/** La portada del CRM: una sola lista con lo que pide algo hoy, de lo más urgente a lo que puede esperar. */
export default function Today() {
  const { session } = useAuth();
  const token = session?.access_token;
  const { leads, cohorts, loading, refetch } = useLeadsContext();
  const students = useStudentTodos(token);
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const s = useMemo(() => {
    const today = todayInBookingTz();
    const upcoming = upcomingCalls(leads, now);
    const waiting = handoffs(leads, new Date(now));
    const toLog = callsToLog(leads, now);
    const todayCalls = upcoming.filter((l) => callDayKey(l.call_at!) === today);
    // Cada persona sale una sola vez, en lo más urgente que tenga
    const seen = new Set([...waiting, ...todayCalls, ...toLog].map((l) => l.id));
    return {
      waiting,
      toLog,
      todayCalls,
      nextCalls: upcoming.filter((l) => callDayKey(l.call_at!) !== today).slice(0, 5),
      due: dueToday(leads, new Date(now)).filter((l) => !seen.has(l.id)),
      gisella: leads.filter((l) => conversationState(l, now) === 'tomas').length,
      goal: goalProgress(enrolledCount(leads), now),
      funnel: campaignFunnel(leads),
    };
  }, [leads, now]);

  const date = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }).format(new Date(now));
  if (loading) {
    return (
      <Page title="Hoy" subtitle={date}>
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </Page>
    );
  }

  const total = s.waiting.length + s.todayCalls.length + s.toLog.length + s.due.length + students.todos.length;
  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const g = s.goal;

  return (
    <Page title="Hoy" subtitle={`${date} · ${total === 0 ? 'nada pendiente' : total === 1 ? '1 cosa por hacer' : `${total} cosas por hacer`}`}>
      <div className="grid gap-8 lg:gap-10 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
        <div className="space-y-8 min-w-0">
          {total === 0 && !students.failed && (
            <div className="card-liquid px-5 py-6 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[var(--signal)] shrink-0" aria-hidden="true" />
              <p className="text-[15px]">Todo al día. {s.gisella > 0 && `Gisella sigue con ${s.gisella} ${s.gisella === 1 ? 'conversación' : 'conversaciones'}.`}</p>
            </div>
          )}

          {s.waiting.length > 0 && (
            <Group title="Esperan tu respuesta" count={s.waiting.length}>
              <List>
                {s.waiting.map((l) => (
                  <li key={l.id} className="px-4 py-3 flex items-center gap-3">
                    <Person lead={l} sub={`${waitedFor(l.wa_last!.created_at, now)} · «${lastPreview(l)}»`} onOpen={setSelectedId} />
                    <Link href={`/portal/conversaciones?lead=${l.id}`} className="shrink-0 inline-flex items-center h-10 px-4 rounded-full portal-cta text-sm">Responder</Link>
                  </li>
                ))}
              </List>
            </Group>
          )}

          {s.todayCalls.length > 0 && (
            <Group title="Llamadas de hoy" count={s.todayCalls.length}>
              <List>
                {s.todayCalls.map((l) => (
                  <li key={l.id} className="px-4 py-3">
                    <div className="flex items-center gap-3 md:gap-4">
                    <span className="w-14 shrink-0">
                      <span className="block text-lg font-semibold tabular-nums leading-tight">{formatCallTime(l.call_at!)}</span>
                      <span className="block text-xs text-white/60">{untilLabel(l.call_at!, now)}</span>
                    </span>
                    <Person lead={l} sub={leadInterest(l) || l.phone || 'Sin programa'} onOpen={setSelectedId} />
                    {l.answers?.meet?.url && (
                      <a href={l.answers.meet.url} target="_blank" rel="noreferrer" aria-label={`Abrir Google Meet con ${l.name}`} title="Google Meet" className="pn-btn-ghost !h-10 !min-w-10 shrink-0"><Video className="w-4 h-4" aria-hidden="true" /></a>
                    )}
                    {l.phone && (
                      <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a ${l.name}`} title="Llamar" className="pn-btn-ghost !h-10 !min-w-10 shrink-0"><Phone className="w-4 h-4" aria-hidden="true" /></a>
                    )}
                    </div>
                    {Date.parse(l.call_at!) <= now && !(l.last_contact_at && Date.parse(l.last_contact_at) > Date.parse(l.call_at!)) && (
                      <div className="mt-3 md:pl-[72px]"><CallOutcome lead={l} token={token} onDone={refetch} /></div>
                    )}
                  </li>
                ))}
              </List>
            </Group>
          )}

          {s.toLog.length > 0 && (
            <Group title="¿Cómo fue la llamada?" count={s.toLog.length} note="Al elegir, la persona pasa a su etapa y se programa el siguiente contacto.">
              <List>
                {s.toLog.map((l) => (
                  <li key={l.id} className="px-4 py-3 flex flex-col xl:flex-row xl:items-center gap-3">
                    <Person lead={l} sub={`${formatCallDate(l.call_at!)} · ${formatCallTime(l.call_at!)}`} onOpen={setSelectedId} />
                    <CallOutcome lead={l} token={token} onDone={refetch} />
                  </li>
                ))}
              </List>
            </Group>
          )}

          {students.todos.length > 0 && (
            <Group title="Alumnos" count={students.todos.length}>
              <List>
                {students.todos.map((t) => (
                  <li key={t.id} className="px-4 py-3 flex items-center gap-3">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold truncate">{t.name}</span>
                      <span className="block mt-0.5 text-sm text-white/60">{t.what}</span>
                    </span>
                    <Link href={t.href} className="pn-btn-ghost !h-10 shrink-0">{t.cta}</Link>
                  </li>
                ))}
              </List>
            </Group>
          )}
          {students.failed && <p role="alert" className="text-sm text-[var(--danger)]">No se han podido cargar todos los pendientes de alumnos. Míralos en Alumnos.</p>}

          {s.due.length > 0 && (
            <Group title="Por contactar" count={s.due.length}>
              <TodayQueue due={s.due} token={token} onChange={refetch} onOpen={setSelectedId} />
            </Group>
          )}
        </div>

        <aside className="space-y-8 lg:border-l lg:border-[var(--portal-line)] lg:pl-8" aria-label="Cómo va">
          <section>
            <h2 className="text-[15px] font-semibold">Matrículas del BIM</h2>
            <p className="mt-2 text-sm text-white/65"><span className="text-3xl font-semibold tabular-nums text-white">{g.enrolled}</span> de {g.goal}, {g.daysLeft > 0 ? `quedan ${g.daysLeft} días` : 'plazo terminado'}</p>
            <div className="mt-3 pn-goal-track" role="img" aria-label={`${g.enrolled} de ${g.goal} matrículas. Hoy tocarían ${g.expected}.`}>
              <div className="pn-goal-fill" style={{ width: `${Math.min(100, (g.enrolled / g.goal) * 100)}%` }} />
              {g.pace !== 'done' && <div className="pn-goal-mark" style={{ left: `calc(${g.elapsed * 100}% - 1px)` }} />}
            </div>
            {g.pace !== 'done' && <p className="mt-2.5 text-sm text-white/60">La raya marca hoy: tocarían {g.expected}.</p>}
            <dl className="mt-4 text-sm divide-y divide-[var(--portal-line)]">
              <div className="flex justify-between py-2"><dt className="text-white/65">Leads desde el 2 de diciembre</dt><dd className="font-semibold tabular-nums">{s.funnel.leads}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-white/65">Han llegado a la llamada</dt><dd className="font-semibold tabular-nums">{s.funnel.call}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-white/65">Conversaciones de Gisella</dt><dd className="font-semibold tabular-nums">{s.gisella}</dd></div>
            </dl>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold">Próximos días</h2>
            {s.nextCalls.length === 0 ? (
              <p className="mt-2 text-sm text-white/60">Sin llamadas reservadas.</p>
            ) : (
              <ul className="mt-1.5 divide-y divide-[var(--portal-line)]">
                {s.nextCalls.map((l) => (
                  <li key={l.id}>
                    <button type="button" onClick={() => setSelectedId(l.id)} className="w-full py-2.5 text-left text-sm cursor-pointer hover:text-[var(--signal)]">
                      <span className="block font-medium truncate">{l.name}</span>
                      <span className="block text-white/60 tabular-nums">{formatCallDate(l.call_at!).split(',')[0]} · {formatCallTime(l.call_at!)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <LeadDetailModal lead={selected} onClose={() => setSelectedId(null)} accessToken={token} onChange={refetch} allLeads={leads} onOpenLead={setSelectedId} cohorts={cohorts} />
    </Page>
  );
}
