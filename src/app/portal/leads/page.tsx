'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarClock,
  MessageCircle,
  MessageSquareText,
  Bot,
  Check,
  CreditCard,
  Download,
  Inbox,
  KanbanSquare,
  List,
  Mail,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext } from './context';
import type { Lead } from './context';
import { isPendingCall, upcomingCalls } from './context';
import { cn } from '@/lib/utils';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import NewLeadModal from '@/components/portal/NewLeadModal';
import ImportLeadsModal from '@/components/portal/ImportLeadsModal';
import CohortModal from '@/components/portal/CohortModal';
import { PIPELINE, cohortStats, formatStartDate, nextStatus, type Cohort } from '@/lib/admissions';
import { contactKeys, leadChannel, leadInterest, leadNote, leadOrigin, statusMeta, statusOptions, timeAgo } from '@/components/portal/leadMeta';
import Link from 'next/link';
import { STATE_LABEL, conversationState, lastPreview, tomasFacts, type ConversationState } from '@/lib/conversation';
import { EmptyState, MoreMenu, Page, Skeleton } from '@/components/portal/ui';
import { phoneFlag } from '@/lib/leadActions';
import { addDays, callDayKey, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { exportLeadsCsv } from '@/lib/leadsCsv';

/** Valores del selector de convocatoria que no son una convocatoria. */
const COHORT_ALL = 'all';
const COHORT_NONE = 'none';

type StatusFilter = 'open' | 'all' | Lead['status'];

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  ...PIPELINE.map((p) => ({ value: p.status as StatusFilter, label: p.label })),
  { value: 'lost', label: 'Descartados' },
];

// Tablero: una columna por etapa (los descartados se ven en la lista). «Pasar a…» lleva a la etapa siguiente.
const BOARD: { status: Lead['status']; title: string; next: Lead['status'] | null; nextLabel: string }[] = [
  ...PIPELINE.map((p) => {
    const next = nextStatus(p.status);
    return { status: p.status, title: p.label, next, nextLabel: PIPELINE.find((x) => x.status === next)?.label || '' };
  }),
];

/** «Hoy 17:00», «Mañana 10:00» o «mar 14 oct 17:00». */
function callWhen(iso: string): string {
  const today = todayInBookingTz();
  const key = callDayKey(iso);
  const day = key === today ? 'Hoy' : key === addDays(today, 1) ? 'Mañana' : formatCallDate(iso).split(',')[0];
  return `${day} ${formatCallTime(iso)}`;
}

/** De dónde viene el lead, para la fila de la lista. */
const originOf = (l: Lead) => {
  if (l.source === 'manual') return 'Añadido a mano';
  if (l.source === 'facebook') return 'Facebook';
  return l.kind === 'call' ? 'Llamada desde la web' : 'Formulario de la web';
};

/** Quién lleva el WhatsApp y qué se ha dicho por última vez. */
function ConversationCell({ lead, compact }: { lead: Lead; compact?: boolean }) {
  const st: ConversationState = conversationState(lead);
  if (st === 'none') return <span className="text-xs text-white/35">—</span>;
  const facts = tomasFacts(lead);
  const preview = st === 'awaiting_tomas' ? 'Gisella le escribirá en cuanto se pueda' : lastPreview(lead);
  return (
    <Link href={`/portal/conversaciones?lead=${lead.id}`} className="group block min-w-0" title={facts.map((f) => `${f.label}: ${f.value}`).join(' · ') || undefined}>
      <span className="flex items-center gap-1.5">
        <span className={cn('pn-state', `pn-state-${st}`)}>{st === 'tomas' && <Bot className="w-3 h-3" aria-hidden="true" />}{STATE_LABEL[st]}</span>
        {!compact && facts.length > 0 && <span className="text-[11px] text-white/45 truncate">{facts.slice(0, 2).map((f) => f.value).join(' · ')}</span>}
      </span>
      {preview && <span className="block mt-1 text-xs text-white/55 truncate group-hover:text-white/80">{preview}</span>}
    </Link>
  );
}

export default function LeadsPage() {
  const { session } = useAuth();
  const { leads, cohorts, loading, refetch } = useLeadsContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<StatusFilter>('open');
  const [mode, setMode] = useState<'list' | 'board'>('list');
  // «Hoy toca» es ahora la portada: los enlaces antiguos con ?vista=hoy van allí
  const oldToday = searchParams?.get('vista') === 'hoy' && !searchParams?.get('open');
  useEffect(() => {
    if (oldToday) router.replace('/portal');
  }, [oldToday, router]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<Lead['status'] | null>(null);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [cohortSel, setCohortSel] = useState<string>(COHORT_ALL);
  const [cohortModal, setCohortModal] = useState<{ cohort?: Cohort } | null>(null);

  // La vista (lista o tablero) se recuerda en este navegador
  useEffect(() => {
    try {
      const saved = localStorage.getItem('leads-mode');
      if (saved === 'board') setMode(saved);
    } catch { /* sin almacenamiento */ }
  }, []);
  const changeMode = (m: 'list' | 'board') => {
    setMode(m);
    try { localStorage.setItem('leads-mode', m); } catch { /* ignore */ }
  };

  // /portal/leads?open=<id> — deep link from the dashboard
  const openParam = searchParams?.get('open');
  useEffect(() => {
    if (openParam) setSelectedId(openParam);
  }, [openParam]);

  const closeModal = () => {
    setSelectedId(null);
    if (openParam) router.replace('/portal/leads');
  };

  const move = async (lead: Lead, next: Lead['status']) => {
    if (!session?.access_token) return;
    setBusyId(lead.id);
    try {
      await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ status: next }),
      });
      await refetch();
    } finally {
      setBusyId(null);
    }
  };

  // Llamada próxima de cada persona: la suya propia o la de otra solicitud con el mismo email / teléfono
  const callOf = useMemo(() => {
    const byKey = new Map<string, Lead>();
    for (const c of upcomingCalls(leads.filter((l) => !!l.call_at))) {
      for (const k of contactKeys(c)) if (!byKey.has(k)) byKey.set(k, c);
    }
    return (l: Lead): Lead | null => {
      if (isPendingCall(l)) return l;
      for (const k of contactKeys(l)) {
        const c = byKey.get(k);
        if (c) return c;
      }
      return null;
    };
  }, [leads]);

  const cohortName = useMemo(() => new Map(cohorts.map((c) => [c.id, c.name])), [cohorts]);

  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((l) => {
      if (cohortSel === COHORT_NONE ? l.cohort_id : cohortSel !== COHORT_ALL && l.cohort_id !== cohortSel) return false;
      if (!q) return true;
      return [l.name, l.email, l.company, l.phone, l.message].some((v) => v?.toLowerCase().includes(q));
    });
  }, [leads, cohortSel, query]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: scoped.length, open: scoped.filter((l) => l.status !== 'lost').length };
    for (const l of scoped) c[l.status] = (c[l.status] || 0) + 1;
    return c;
  }, [scoped]);

  const sorted = (rows: Lead[]) =>
    rows.slice().sort((a, b) => {
      // Con llamada próxima primero (por fecha); el resto, lo más reciente arriba
      const ca = callOf(a);
      const cb = callOf(b);
      if (ca && cb) return new Date(ca.call_at!).getTime() - new Date(cb.call_at!).getTime();
      if (ca) return -1;
      if (cb) return 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  // «Abiertos» deja fuera los descartados, salvo al buscar: una búsqueda mira en todos
  const filtered = sorted(status === 'all' || (status === 'open' && query.trim()) ? scoped : scoped.filter((l) => (status === 'open' ? l.status !== 'lost' : l.status === status)));
  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;

  const newLeadButton = (
    <button onClick={() => setNewLeadOpen(true)} className="flex items-center gap-1.5 px-4 h-9 rounded-full portal-cta text-xs font-semibold cursor-pointer">
      <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Nuevo lead</span><span className="sm:hidden">Nuevo</span>
    </button>
  );
  const newLeadModal = newLeadOpen ? (
    <NewLeadModal
      token={session?.access_token}
      onClose={() => setNewLeadOpen(false)}
      onCreated={() => {
        setNewLeadOpen(false);
        refetch();
      }}
    />
  ) : null;

  const importModal = importOpen ? (
    <ImportLeadsModal token={session?.access_token} cohorts={cohorts} onClose={() => setImportOpen(false)} onImported={refetch} />
  ) : null;
  const cohortModalEl = cohortModal ? (
    <CohortModal
      token={session?.access_token}
      cohort={cohortModal.cohort}
      onClose={() => setCohortModal(null)}
      onSaved={(id) => {
        setCohortModal(null);
        // Si se acaba de crear una, se enseña; si se eliminó, se vuelve a todos los leads
        if (id && !cohortModal.cohort) setCohortSel(id);
        else if (!id) setCohortSel(COHORT_ALL);
        refetch();
      }}
    />
  ) : null;

  const actions = (
    <>
      {newLeadButton}
      <MoreMenu
        items={[
          { label: 'Importar leads de Facebook', icon: <Upload />, onSelect: () => setImportOpen(true) },
          ...(leads.length > 0 ? [{ label: 'Exportar CSV', icon: <Download />, onSelect: () => exportLeadsCsv(leads) }] : []),
          { label: cohorts.length ? 'Nueva convocatoria' : 'Crear la convocatoria del máster', icon: <CalendarClock />, onSelect: () => setCohortModal({}) },
        ]}
      />
    </>
  );

  const viewToggle = (
    <div className="pn-seg" role="group" aria-label="Vista">
      {([['list', List, 'Lista'], ['board', KanbanSquare, 'Tablero']] as const).map(([m, Icon, label]) => (
        <button key={m} onClick={() => changeMode(m)} aria-pressed={mode === m} aria-label={label} title={label} className="pn-seg-btn !px-2.5">
          <Icon className="w-4 h-4" aria-hidden="true" />
          <span className="hidden xl:inline">{label}</span>
        </button>
      ))}
    </div>
  );

  if (loading) {
    return (
      <Page title="Leads">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </Page>
    );
  }

  if (leads.length === 0) {
    return (
      <Page title="Leads" actions={actions}>
        <EmptyState
          icon={<Inbox className="w-6 h-6" />}
          title="Sin leads todavía"
          text="Cuando alguien pida una llamada o información desde la web, aparecerá aquí. También puedes añadir uno a mano o importar los de Facebook."
        />
        {newLeadModal}
        {importModal}
      </Page>
    );
  }

  const Card = ({ lead, compact }: { lead: Lead; compact?: boolean }) => {
    const meta = statusMeta(lead.status, lead.kind);
    const call = callOf(lead);
    const interest = leadInterest(lead);
    const note = leadNote(lead.message);
    const step = BOARD.find((b) => b.status === lead.status);
    return (
      <div className={cn('card-liquid rounded-3xl overflow-hidden', compact && 'rounded-2xl')}>
        <div className="flex items-stretch">
          <button onClick={() => setSelectedId(lead.id)} className="flex-1 min-w-0 text-left px-4 py-3.5 hover:bg-white/[0.03] transition-colors cursor-pointer">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold truncate">{lead.name}</span>
                  {!compact && (
                    <span className={cn('px-2 py-0.5 text-[11px] rounded-full inline-flex items-center gap-1.5 shrink-0', meta.badgeClass)}>
                      <span className={cn('w-1.5 h-1.5 rounded-full', meta.dotColor)} />
                      {meta.label}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-x-3 gap-y-0.5 text-xs text-white/50 mt-1 flex-wrap">
                  {lead.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3 shrink-0" />{lead.phone}</span>}
                  {!compact && lead.email && <span className="flex items-center gap-1 truncate max-w-[220px]"><Mail className="w-3 h-3 shrink-0" />{lead.email}</span>}
                  {!compact && lead.company && <span className="flex items-center gap-1 truncate"><Building2 className="w-3 h-3 shrink-0" />{lead.company}</span>}
                </div>
              </div>
              {!compact && <span className="text-xs text-white/55 shrink-0 pt-0.5">{timeAgo(lead.created_at)}</span>}
            </div>

            <div className="flex items-center gap-2 mt-2.5 flex-wrap">
              {call ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/30 rounded-full px-2.5 py-0.5">
                  <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                  Llamada · {callWhen(call.call_at!)}
                </span>
              ) : null}
              <span className="text-xs text-white/50">{originOf(lead)}{interest ? ` · ${interest}` : ''}{lead.cohort_id && cohortName.get(lead.cohort_id) ? ` · ${cohortName.get(lead.cohort_id)}` : ''}</span>
            </div>
            {!compact && note && lead.kind !== 'call' && conversationState(lead) === 'none' && <p className="text-sm text-white/50 line-clamp-1 mt-2">{note}</p>}
          </button>

          {!compact && lead.phone && (
            <div className="flex flex-col border-l border-white/10 divide-y divide-white/10 shrink-0 w-12">
              {lead.phone && (
                <a href={`tel:${lead.phone}`} aria-label={`Llamar a ${lead.name}`} className="flex-1 min-h-10 flex items-center justify-center hover:bg-white/[0.06] text-white/70">
                  <Phone className="w-4 h-4" />
                </a>
              )}
              {lead.phone && (
                <Link href={`/portal/conversaciones?lead=${lead.id}`} aria-label={`WhatsApp con ${lead.name}`} className="flex-1 min-h-10 flex items-center justify-center hover:bg-white/[0.06] text-white/70">
                  <MessageCircle className="w-4 h-4" />
                </Link>
              )}
            </div>
          )}
        </div>
        {conversationState(lead) !== 'none' && (
          <div className="px-4 py-2.5 border-t border-white/10">
            <ConversationCell lead={lead} compact={compact} />
          </div>
        )}
        {compact && step?.next && (
          <button
            onClick={() => move(lead, step.next!)}
            disabled={busyId === lead.id}
            className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[var(--signal)] border-t border-white/10 hover:bg-[var(--signal)]/10 disabled:opacity-40 cursor-pointer"
          >
            Pasar a {step.nextLabel} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const Table = () => (
    <div className="hidden md:block card-liquid rounded-2xl overflow-hidden">
      <table className="pn-table w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className="!pl-5">Persona</th>
            <th scope="col">Etapa</th>
            <th scope="col">Conversación</th>
            <th scope="col" className="hidden lg:table-cell">Interés y origen</th>
            <th scope="col" className="text-right !pr-5">Entró</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((lead) => {
            const call = callOf(lead);
            const interest = leadInterest(lead);
            const origin = leadOrigin(lead) || leadChannel(lead).label;
            const campaign = leadChannel(lead).campaign;
            return (
              <tr key={lead.id} onClick={() => setSelectedId(lead.id)}>
                <td className="!pl-5 max-w-[240px]">
                  <button onClick={() => setSelectedId(lead.id)} className="text-left cursor-pointer block w-full min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">{phoneFlag(lead.phone)}</span>
                      <span className="font-semibold truncate">{lead.name}</span>
                    </span>
                    <span className="block text-xs text-white/50 truncate tabular-nums mt-0.5 pl-6">{lead.phone || lead.email || '—'}</span>
                  </button>
                </td>
                <td onClick={(e) => e.stopPropagation()} className="cursor-default">
                  <span className="relative inline-block">
                    <span className={cn('pn-stage-dot', statusMeta(lead.status).dotColor)} aria-hidden="true" />
                    <select
                      value={lead.status}
                      disabled={busyId === lead.id}
                      onChange={(e) => move(lead, e.target.value as Lead['status'])}
                      aria-label={`Etapa de ${lead.name}`}
                      className="pn-stage-select disabled:opacity-50"
                    >
                      {statusOptions(lead.kind).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </span>
                  {call && (
                    <span className="flex items-center gap-1 mt-0.5 pl-2 text-xs font-medium text-[var(--signal)] whitespace-nowrap">
                      <PhoneCall className="w-3 h-3" aria-hidden="true" /> {callWhen(call.call_at!)}
                    </span>
                  )}
                </td>
                <td className="max-w-[300px]" onClick={(e) => e.stopPropagation()}>
                  <ConversationCell lead={lead} />
                </td>
                <td className="hidden lg:table-cell max-w-[220px]">
                  <span className="block truncate">{interest || '—'}</span>
                  <span className="block text-xs text-white/50 truncate" title={campaign ? `Campaña ${campaign}` : undefined}>{origin}</span>
                </td>
                <td className="text-right !pr-5 text-xs text-white/50 whitespace-nowrap">{timeAgo(lead.created_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const cohort = cohorts.find((c) => c.id === cohortSel);
  const inCohort = cohort ? cohortStats(cohort, leads) : null;
  const stageFilters = ([
    { v: 'open', label: 'Abiertos' },
    ...PIPELINE.map((p) => ({ v: p.status, label: p.label })),
    { v: 'lost', label: 'Descartados' },
    { v: 'all', label: 'Todos' },
  ] as { v: StatusFilter; label: string }[]);

  return (
    <Page title="Leads" subtitle={`${counts.open} abiertos de ${scoped.length}`} actions={actions}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
          <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre, email o teléfono"
            aria-label="Buscar leads"
            className="w-full h-10 pl-10 pr-3 border border-[var(--portal-line-strong)] rounded-full text-sm outline-none"
          />
        </div>
        {viewToggle}
        {cohorts.length > 0 && (
          <select value={cohortSel} onChange={(e) => setCohortSel(e.target.value)} aria-label="Convocatoria" className="h-10 w-full sm:w-auto sm:max-w-[16rem] rounded-full border border-[var(--portal-line-strong)] px-3.5 text-sm cursor-pointer">
            <option value={COHORT_ALL}>Todas las convocatorias</option>
            {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={COHORT_NONE}>Sin convocatoria</option>
          </select>
        )}
        {cohort && inCohort && (
          <p className="text-sm text-white/65">
            Empieza el {formatStartDate(cohort.starts_at)} · {inCohort.paid + inCohort.enrolled}{cohort.capacity > 0 ? ` de ${cohort.capacity}` : ''} matriculados
            <button type="button" onClick={() => setCohortModal({ cohort })} className="ml-3 text-[var(--signal)] font-medium cursor-pointer">Editar</button>
          </p>
        )}
      </div>

      {/* Filtro por etapa */}
      <div>
        {mode === 'list' ? (
          <div className="flex items-center gap-1 overflow-x-auto -mx-1 px-1" role="group" aria-label="Filtrar por etapa">
            {stageFilters.map((k) => (
              <button key={k.v} onClick={() => setStatus(k.v)} aria-pressed={status === k.v} className="pn-filter">
                {k.v !== 'all' && k.v !== 'open' && <span className={cn('w-1.5 h-1.5 rounded-full', statusMeta(k.v).dotColor)} aria-hidden="true" />}
                {k.label}
                <span className="pn-filter-n">{counts[k.v] ?? 0}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-white/55">
            <span className="hidden md:inline">Arrastra cada tarjeta a su etapa, o usa «Pasar a…».</span><span className="md:hidden">Desliza para ver las etapas y usa «Pasar a…».</span>
          </p>
        )}
      </div>

      {mode === 'list' ? (
        filtered.length === 0 ? (
          <EmptyState icon={<Search className="w-6 h-6" />} title="Nada coincide" text="Prueba con otros filtros o borra la búsqueda." />
        ) : (
          <>
          {Table()}
          <ul className="space-y-3 md:hidden">
            {filtered.map((lead, i) => (
              <li key={lead.id} className="pn-in" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <Card lead={lead} />
              </li>
            ))}
          </ul>
          </>
        )
      ) : (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 md:scroll-px-0 pb-3 -mx-4 px-4 md:mx-0 md:px-0">
          {BOARD.map((col) => {
            const rows = sorted(scoped.filter((l) => l.status === col.status));
            return (
              <section
                key={col.status}
                onDragOver={(e) => { e.preventDefault(); setDropOn(col.status); }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropOn(null); }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropOn(null);
                  const lead = leads.find((l) => l.id === e.dataTransfer.getData('text/plain'));
                  if (lead && lead.status !== col.status) move(lead, col.status);
                }}
                className={cn(dropOn === col.status && 'rounded-2xl bg-[var(--signal)]/[0.07] outline-2 outline-offset-4 outline-[var(--signal)]/40', 'snap-start shrink-0 w-[82%] sm:w-[48%] md:w-auto md:flex-1 md:min-w-[196px] flex flex-col gap-2.5')}
              >
                <h2 className="pn-title flex items-center justify-between px-1">
                  <span className="flex items-center gap-2"><span className={cn('w-1.5 h-1.5 rounded-full', statusMeta(col.status).dotColor)} />{col.title}</span>
                  <span className="tabular-nums text-white/60">{rows.length}</span>
                </h2>
                {rows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/12 py-8 text-center text-xs text-white/35">Vacío</div>
                ) : (
                  rows.map((lead) => (
                    <div key={lead.id} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', lead.id); e.dataTransfer.effectAllowed = 'move'; }} className="md:cursor-grab">
                      {Card({ lead, compact: true })}
                    </div>
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      {newLeadModal}
      {importModal}
      {cohortModalEl}
      <LeadDetailModal lead={selected} onClose={closeModal} accessToken={session?.access_token} onChange={refetch} allLeads={leads} onOpenLead={setSelectedId} cohorts={cohorts} />
    </Page>
  );
}
