'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, IdCard, Pause, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, type Lead } from '@/app/portal/leads/context';
import ChatAvatar from '@/components/portal/ChatAvatar';
import ChatSide from '@/components/portal/ChatSide';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import WhatsAppThread from '@/components/portal/WhatsAppThread';
import { leadInterest } from '@/components/portal/leadMeta';
import { TZ, WINDOW_MS, ago, waitingFirst, windowEnd } from '@/lib/chatView';
import { phoneCountry } from '@/lib/leadActions';
import { conversationState, gisellaChats, inboxOrder, lastPreview, type ConversationState } from '@/lib/conversation';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'needs_team' | 'tomas';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'needs_team', label: 'Por responder' },
  { id: 'tomas', label: 'Gisella' },
];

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

/** Lo que hay que saber de un vistazo: cuánto queda para contestarle, quién la lleva o si algo no llegó. */
function Tag({ lead: l, state, end }: { lead: Lead; state: ConversationState; end: number | null }) {
  if (state === 'needs_team') {
    if (l.wa_last?.status === 'failed') return <span className="ch-tag text-[var(--ch-late)]">No llegó</span>;
    if (!end) return <span className="ch-tag text-[var(--ch-late)]">Plantilla</span>;
    return <span className={cn('ch-tag', end - Date.now() < WINDOW_MS / 4 ? 'text-[var(--ch-soon)]' : 'text-[var(--signal)]')}>Quedan {ago(Date.now() - (end - Date.now()))}</span>;
  }
  if (state === 'tomas' || state === 'awaiting_tomas') return <><Sparkles className="w-4 h-4 shrink-0 text-[var(--signal)]" aria-hidden="true" /><span className="sr-only">La lleva Gisella</span></>;
  if (state === 'paused') return <><Pause className="w-4 h-4 shrink-0 text-[var(--portal-muted)]" aria-hidden="true" /><span className="sr-only">En pausa</span></>;
  return null;
}

function Row({ lead: l, state, active, onOpen }: { lead: Lead; state: ConversationState; active: boolean; onOpen: () => void }) {
  const waits = state === 'needs_team';
  const end = windowEnd(l.wa_last_inbound_at);
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={active ? 'true' : undefined} className="ch-row">
        <ChatAvatar name={l.name} size={waits ? 42 : 50} until={waits ? end : undefined} />
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-2">
            <span className={cn('text-[16px] truncate flex-1', waits ? 'font-bold' : 'font-medium')}>{l.name}</span>
            <span className="text-[13px] shrink-0 tabular-nums text-[var(--portal-muted)]">{stamp(l.wa_last?.created_at || l.created_at)}</span>
          </span>
          <span className="flex items-center gap-2 mt-1">
            <span className={cn('text-[14.5px] truncate flex-1', !waits && 'text-[var(--portal-muted)]')}>{state === 'awaiting_tomas' ? `${leadInterest(l) || 'Máster'}. Le escribirá Gisella` : lastPreview(l)}</span>
            <Tag lead={l} state={state} end={end} />
          </span>
        </span>
      </button>
    </li>
  );
}

/**
 * Chats de WhatsApp: a la izquierda las conversaciones, primero quien espera respuesta del equipo; en el centro, el chat;
 * y a la derecha, en pantallas anchas, lo que se sabe de la persona.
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

  // Los avisos de Telegram antiguos llevan a ?aprende=1: ahora está en la pestaña de Gisella
  const learn = params?.get('aprende') === '1';
  useEffect(() => {
    if (learn) router.replace('/portal/gisella');
  }, [learn, router]);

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
    const c: Record<Filter, number> = { all: rows.length, needs_team: 0, tomas: 0 };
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

  const waiting = useMemo(() => waitingFirst(visible), [visible]);
  const rest = useMemo(() => visible.filter((l) => !waiting.includes(l)), [visible, waiting]);

  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const open = (id: string | null) => router.replace(id ? `/portal/conversaciones?lead=${id}` : '/portal/conversaciones', { scroll: false });

  // En pantalla grande siempre hay una conversación abierta: la primera que espera
  const first = (waiting[0] ?? rest[0])?.id;
  useEffect(() => {
    if (!selectedId && first && !learn && window.matchMedia('(min-width: 768px)').matches) router.replace(`/portal/conversaciones?lead=${first}`, { scroll: false });
  }, [selectedId, first, learn, router]);

  const sub = selected ? [leadInterest(selected), phoneCountry(selected.phone)?.name].filter(Boolean).join(' · ') || selected.phone : '';
  return (
    <div className="flex-1 min-w-0 min-h-0 flex overflow-hidden bg-[var(--portal-surface)]">
      <aside className={cn('ch-list w-full md:w-[340px] lg:w-[392px] shrink-0 flex flex-col min-h-0', selected && 'hidden md:flex')} aria-label="Conversaciones">
        <div className="px-5 pt-6 pb-4 grid grid-cols-[minmax(0,1fr)] gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-[32px] leading-none font-semibold">Chats</h1>
              <p className="text-[15px] text-[var(--portal-muted)] mt-2.5" role="status">{loading ? 'Cargando…' : counts.needs_team === 0 ? 'Nadie espera tu respuesta' : counts.needs_team === 1 ? '1 persona espera tu respuesta' : `${counts.needs_team} personas esperan tu respuesta`}</p>
            </div>
            <Link href="/portal/gisella" aria-label="Ajustes de Gisella" title="Ajustes de Gisella" className="w-11 h-11 -mt-1 rounded-full grid place-items-center bg-[#fff]/10 hover:bg-[#fff]/20 transition-colors"><SlidersHorizontal className="w-5 h-5" aria-hidden="true" /></Link>
          </div>
          <div className="relative">
            <Search className="w-5 h-5 text-[var(--portal-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" aria-label="Buscar por nombre, teléfono o mensaje" className="ch-search w-full h-12 !pl-12 pr-4 rounded-2xl text-[16px]" />
          </div>
          <div className="flex gap-1 p-1 rounded-2xl bg-[#fff]/10" role="group" aria-label="Filtrar">
            {FILTERS.filter((f) => f.id !== 'tomas' || gisellaChats()).map((f) => <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className="ch-tab">{f.label}{f.id !== 'all' && counts[f.id] > 0 && <span className="tabular-nums"> {counts[f.id]}</span>}</button>)}
          </div>
        </div>

        {loading ? (
          <div className="px-3 space-y-2" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[72px] rounded-2xl bg-[#fff]/[0.06]" />)}</div>
        ) : visible.length === 0 ? (
          <p className="px-8 py-10 text-center text-[15px] leading-relaxed text-[var(--portal-muted)]">{rows.length === 0 ? 'Cuando alguien escriba al WhatsApp de admisiones, aparecerá aquí.' : query.trim() ? 'Nadie coincide con la búsqueda.' : 'Aquí no hay nadie ahora mismo.'}</p>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-4">
            {waiting.length > 0 && <ul aria-label="Esperan tu respuesta" className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{waiting.map((l) => <Row key={l.id} lead={l} state="needs_team" active={l.id === selectedId} onOpen={() => open(l.id)} />)}</ul>}
            {waiting.length > 0 && rest.length > 0 && <div className="h-px mx-3 my-3 bg-[var(--portal-line-strong)]" />}
            {rest.length > 0 && <ul aria-label="Las demás conversaciones" className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{rest.map((l) => <Row key={l.id} lead={l} state={conversationState(l)} active={l.id === selectedId} onOpen={() => open(l.id)} />)}</ul>}
          </div>
        )}
      </aside>

      <section className={cn('ch-canvas flex-1 min-w-0 flex flex-col min-h-0', !selected && 'hidden md:flex')} aria-label={selected ? `Chat con ${selected.name}` : 'Chat'}>
        {selected ? (
          <WhatsAppThread
            key={selected.id} leadId={selected.id} token={session?.access_token} onChange={refetch} fill
            header={(mode) => (
              <header className="flex items-center gap-3 px-3 md:px-6 h-[76px] shrink-0 bg-[var(--portal-surface)]">
                <button type="button" onClick={() => open(null)} className="md:hidden w-11 h-11 -mr-1 rounded-full grid place-items-center cursor-pointer" aria-label="Volver a la lista"><ArrowLeft className="w-6 h-6" /></button>
                <span className="hidden sm:block"><ChatAvatar name={selected.name} size={44} /></span>
                <div className="flex-1 min-w-0">
                  <h2 className="text-[18px] leading-tight font-semibold truncate">{selected.name}</h2>
                  <p className="text-[14px] text-[var(--portal-muted)] truncate mt-0.5">{sub}</p>
                </div>
                {mode}
                <button type="button" onClick={() => setDetailOpen(true)} aria-label="Abrir su ficha" className="xl:hidden w-11 h-11 rounded-full grid place-items-center bg-[var(--portal-surface-3)] cursor-pointer"><IdCard className="w-5 h-5" /></button>
              </header>
            )}
          />
        ) : !loading && <p className="m-auto max-w-xs text-center text-[var(--portal-muted)]">Elige una conversación de la lista.</p>}
      </section>

      {selected && <aside aria-label={`Datos de ${selected.name}`} className="hidden xl:block w-[336px] shrink-0 overflow-y-auto bg-[var(--portal-surface)]"><ChatSide key={selected.id} lead={selected} token={session?.access_token} onChange={refetch} onDetail={() => setDetailOpen(true)} /></aside>}

      <LeadDetailModal lead={detailOpen ? selected : null} onClose={() => setDetailOpen(false)} accessToken={session?.access_token} onChange={refetch} allLeads={leads} onOpenLead={(id) => open(id)} cohorts={cohorts} />
    </div>
  );
}
