'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bot, CalendarCheck, GraduationCap, IdCard, MessagesSquare, Phone, Search } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, type Lead } from '@/app/portal/leads/context';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import WhatsAppThread from '@/components/portal/WhatsAppThread';
import TomasLessons from '@/components/portal/TomasLessons';
import { EmptyState, Skeleton } from '@/components/portal/ui';
import { leadInterest, statusMeta } from '@/components/portal/leadMeta';
import { phoneFlag } from '@/lib/leadActions';
import { STATE_LABEL, TOMAS_CHATS, conversationState, inboxOrder, lastPreview, tomasFacts, type ConversationState } from '@/lib/conversation';
import { formatCallDate, formatCallTime } from '@/lib/booking';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'needs_team' | 'tomas' | 'team' | 'awaiting_tomas';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'needs_team', label: 'Te necesitan' },
  ...(TOMAS_CHATS ? [{ id: 'tomas' as const, label: 'Gisella' }] : []),
  { id: 'team', label: 'Equipo' },
  ...(TOMAS_CHATS ? [{ id: 'awaiting_tomas' as const, label: 'Por escribir' }] : []),
];

const TZ = 'Europe/Madrid';
const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
/** «14:05», «Ayer», «lun» o «12 dic». */
function stamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
  if (dayKey(d) === dayKey(new Date(now.getTime() - 86400000))) return 'Ayer';
  if (now.getTime() - d.getTime() < 6 * 86400000) return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, weekday: 'short' }).format(d);
  return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, day: 'numeric', month: 'short' }).format(d);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '·';

function StatePill({ state }: { state: ConversationState }) {
  if (state === 'none') return null;
  return <span className={cn('pn-state', `pn-state-${state}`)}>{state === 'tomas' && <Bot className="w-3 h-3" aria-hidden="true" />}{STATE_LABEL[state]}</span>;
}

/**
 * Bandeja de conversaciones de WhatsApp (como WhatsApp Web): a la izquierda todas las conversaciones, primero las
 * que Gisella ha pasado al equipo; a la derecha el chat con lo que Gisella sabe de la persona. Se escribe por la API.
 */
export default function ConversationsPage() {
  const { session } = useAuth();
  const { leads, cohorts, loading, refetch } = useLeadsContext();
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params?.get('lead') || null;
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  const [lessonsOpen, setLessonsOpen] = useState(params?.get('aprende') === '1');

  const rows = useMemo(() => {
    const now = Date.now();
    return inboxOrder(
      leads.filter((l) => {
        const st = conversationState(l, now);
        return st !== 'none' && st !== 'paused' ? true : st === 'paused' && (l.wa_count || 0) > 0;
      }),
      now,
    );
  }, [leads]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, needs_team: 0, tomas: 0, team: 0, awaiting_tomas: 0 };
    for (const l of rows) {
      const st = conversationState(l);
      if (st in c) c[st as Filter]++;
    }
    return c;
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((l) => {
      if (filter !== 'all' && conversationState(l) !== filter) return false;
      if (!q) return true;
      return [l.name, l.phone, l.email, l.wa_last?.body].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, filter, query]);

  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const open = (id: string | null) => router.replace(id ? `/portal/conversaciones?lead=${id}` : '/portal/conversaciones', { scroll: false });

  return (
    <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      <header className={cn('flex-shrink-0 px-4 md:px-8 pt-5 md:pt-8 pb-4', selected && 'hidden md:block')}>
        <div className="mx-auto w-full max-w-[1400px] flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] md:text-[28px] leading-tight font-semibold">Conversaciones</h1>
            <p className="text-sm text-white/55 mt-1">
              {counts.needs_team > 0 ? `${counts.needs_team} ${counts.needs_team === 1 ? 'espera' : 'esperan'} tu respuesta` : 'Nadie espera respuesta del equipo'}{TOMAS_CHATS && ` · Gisella lleva ${counts.tomas}`}
            </p>
          </div>
          {TOMAS_CHATS && (
          <button
            type="button"
            onClick={() => setLessonsOpen(true)}
            className="shrink-0 inline-flex items-center gap-2 rounded-full border border-white/15 hover:border-white/40 px-4 py-2 text-sm font-medium cursor-pointer"
          >
            <GraduationCap className="w-4 h-4" aria-hidden="true" /> Lo que aprende
          </button>
          )}
        </div>
      </header>

      {TOMAS_CHATS && lessonsOpen && session?.access_token && <TomasLessons token={session.access_token} onClose={() => setLessonsOpen(false)} />}

      <div className="flex-1 min-h-0 px-0 md:px-8 pb-0 md:pb-6">
        <div className="mx-auto w-full max-w-[1400px] h-full md:rounded-2xl md:border md:border-[var(--portal-line)] bg-[var(--portal-surface)] overflow-hidden flex">
          {/* Lista */}
          <aside className={cn('w-full md:w-[340px] lg:w-[380px] shrink-0 flex flex-col md:border-r border-white/10 min-h-0', selected && 'hidden md:flex')} aria-label="Conversaciones">
            <div className="p-3 space-y-2.5 border-b border-white/10">
              <div className="relative">
                <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar nombre, teléfono o mensaje"
                  aria-label="Buscar conversaciones"
                  className="w-full h-10 pl-10 pr-3 rounded-full border text-sm outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar">
                {FILTERS.map((f) => (
                  <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className="pn-chip shrink-0">
                    {f.label}
                    <span className={cn('tabular-nums', filter === f.id ? 'opacity-70' : 'text-white/40')}>{counts[f.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="p-3 space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
            ) : visible.length === 0 ? (
              <div className="p-6 text-center text-sm text-white/55">
                {rows.length === 0
                  ? 'Aún no hay conversaciones. Cuando un lead escriba al WhatsApp de admisiones, aparecerá aquí.'
                  : filter === 'needs_team'
                    ? 'Nadie espera respuesta del equipo ahora mismo.'
                    : 'Nada coincide con la búsqueda.'}
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto overscroll-contain">
                {visible.map((l) => {
                  const st = conversationState(l);
                  const active = l.id === selectedId;
                  return (
                    <li key={l.id}>
                      <button onClick={() => open(l.id)} aria-current={active ? 'true' : undefined} className={cn('pn-row w-full text-left flex gap-3 px-3.5 py-3 cursor-pointer', active && 'pn-row-active')}>
                        <span className={cn('pn-avatar shrink-0', st === 'needs_team' && 'pn-avatar-alert')} aria-hidden="true">{initials(l.name)}</span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-baseline gap-2">
                            <span className={cn('text-sm truncate flex-1', st === 'needs_team' ? 'font-semibold' : 'font-medium')}>{l.name}</span>
                            <span className={cn('text-[11px] shrink-0 tabular-nums', st === 'needs_team' ? 'text-[var(--signal)] font-semibold' : 'text-white/45')}>
                              {stamp(l.wa_last?.created_at || l.created_at)}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 mt-0.5">
                            <span className={cn('text-xs truncate flex-1', st === 'needs_team' ? 'text-white/80' : 'text-white/55')}>
                              {st === 'awaiting_tomas' ? `${leadInterest(l) || 'Máster'} · le escribirá Gisella` : lastPreview(l)}
                            </span>
                            <StatePill state={st} />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Chat */}
          <section className={cn('flex-1 min-w-0 flex flex-col min-h-0', !selected && 'hidden md:flex')} aria-label="Chat">
            {selected ? (
              <ChatPane key={selected.id} lead={selected} token={session?.access_token} onBack={() => open(null)} onDetail={() => setDetailOpen(true)} onChange={refetch} />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <EmptyState
                  icon={<MessagesSquare className="w-6 h-6" />}
                  title="Elige una conversación"
                  text="Arriba de la lista salen las que esperan tu respuesta. Lo que escribas aquí sale por WhatsApp desde el número de admisiones."
                />
              </div>
            )}
          </section>
        </div>
      </div>

      <LeadDetailModal
        lead={detailOpen ? selected : null}
        onClose={() => setDetailOpen(false)}
        accessToken={session?.access_token}
        onChange={refetch}
        allLeads={leads}
        onOpenLead={(id) => open(id)}
        cohorts={cohorts}
      />
    </div>
  );
}

function ChatPane({ lead, token, onBack, onDetail, onChange }: { lead: Lead; token?: string; onBack: () => void; onDetail: () => void; onChange: () => void }) {
  const meta = statusMeta(lead.status, lead.kind);
  const facts = tomasFacts(lead);
  const interest = leadInterest(lead);
  const upcomingCall = lead.call_at && new Date(lead.call_at).getTime() > Date.now() ? lead.call_at : null;
  return (
    <>
      <div className="flex items-center gap-3 px-3 md:px-4 py-3 border-b border-white/10">
        <button onClick={onBack} className="md:hidden w-10 h-10 -ml-1 rounded-full flex items-center justify-center hover:bg-white/[0.06] cursor-pointer" aria-label="Volver a la lista">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span className="pn-avatar shrink-0" aria-hidden="true">{initials(lead.name)}</span>
        <div className="flex-1 min-w-0">
          <p className="flex items-center gap-2 min-w-0">
            <span className="text-[15px] font-semibold truncate">{lead.name}</span>
            <span className={cn('px-2 py-0.5 text-[11px] rounded-full inline-flex items-center gap-1.5 shrink-0', meta.badgeClass)}>
              <span className={cn('w-1.5 h-1.5 rounded-full', meta.dotColor)} />
              {meta.label}
            </span>
          </p>
          <p className="text-xs text-white/55 truncate tabular-nums">
            <span aria-hidden="true">{phoneFlag(lead.phone)} </span>
            {lead.phone || 'Sin teléfono'}
            {interest ? ` · ${interest}` : ''}
          </p>
        </div>
        {lead.phone && (
          <a href={`tel:${lead.phone}`} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/[0.06] text-white/70 hover:text-white" aria-label={`Llamar a ${lead.name}`} title="Llamar">
            <Phone className="w-4 h-4" />
          </a>
        )}
        <button onClick={onDetail} className="h-9 px-3 rounded-full border border-white/15 hover:border-[var(--portal-line-strong)] text-xs font-medium inline-flex items-center gap-1.5 text-white/75 hover:text-white cursor-pointer">
          <IdCard className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Ficha</span>
        </button>
      </div>

      {(facts.length > 0 || upcomingCall) && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1.5 px-4 py-2.5 border-b border-white/10 bg-[var(--portal-surface-2)] text-xs">
          {upcomingCall && (
            <div className="flex items-center gap-1.5 text-[var(--signal)] font-semibold">
              <CalendarCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <dt className="sr-only">Llamada</dt>
              <dd>Llamada {formatCallDate(upcomingCall).split(',')[0]} {formatCallTime(upcomingCall)}</dd>
            </div>
          )}
          {facts.map((f) => (
            <div key={f.label} className="flex gap-1.5 min-w-0 max-w-full">
              <dt className="text-white/50 shrink-0">{f.label}</dt>
              <dd className="font-medium truncate">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <WhatsAppThread leadId={lead.id} token={token} onChange={onChange} fill />
    </>
  );
}
