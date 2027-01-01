'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bot, IdCard, MessagesSquare, Phone, Search } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, type Lead } from '@/app/portal/leads/context';
import Avatar from '@/components/portal/Avatar';
import ChatSide from '@/components/portal/ChatSide';
import LeadDetailModal from '@/components/portal/LeadDetailModal';
import WhatsAppThread from '@/components/portal/WhatsAppThread';
import { EmptyState, Skeleton } from '@/components/portal/ui';
import { leadInterest } from '@/components/portal/leadMeta';
import { TZ, ago, waitingFirst, windowEnd } from '@/lib/chatView';
import { phoneFlag } from '@/lib/leadActions';
import { conversationState, gisellaChats, inboxOrder, lastPreview, type ConversationState } from '@/lib/conversation';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'needs_team' | 'tomas' | 'team' | 'awaiting_tomas' | 'paused';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'needs_team', label: 'Por responder' },
  { id: 'tomas', label: 'Gisella' },
  { id: 'team', label: 'Al día' },
  { id: 'awaiting_tomas', label: 'Por escribir' },
  { id: 'paused', label: 'En pausa' },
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

function Row({ lead: l, state, active, onOpen }: { lead: Lead; state: ConversationState; active: boolean; onOpen: () => void }) {
  const waits = state === 'needs_team';
  const failed = l.wa_last?.status === 'failed';
  const end = windowEnd(l.wa_last_inbound_at);
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={active ? 'true' : undefined} className={cn('pn-row w-full text-left flex gap-3 px-4 py-3.5 cursor-pointer', active && 'pn-row-active')}>
        <Avatar name={l.name} on={waits} size={44} />
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-2">
            <span className={cn('text-[15px] truncate flex-1', waits ? 'font-semibold' : 'font-medium')}>{l.name}</span>
            <span className="text-[13px] shrink-0 tabular-nums text-white/65">{stamp(l.wa_last?.created_at || l.created_at)}</span>
          </span>
          <span className={cn('block text-sm truncate mt-0.5', waits ? '' : 'text-white/65')}>{state === 'awaiting_tomas' ? `${leadInterest(l) || 'Máster'}. Le escribirá Gisella` : lastPreview(l)}</span>
          {waits && <span className="block text-[13px] font-semibold mt-1 text-[var(--signal)]">{failed ? 'No le ha llegado tu último mensaje' : `Espera desde hace ${ago(Date.parse(l.wa_last!.created_at))}${end ? '' : '. Solo con plantilla'}`}</span>}
          {state === 'tomas' && <span className="flex items-center gap-1 text-[13px] text-white/65 mt-1"><Bot className="w-4 h-4" aria-hidden="true" /> La lleva Gisella</span>}
          {state === 'paused' && <span className="block text-[13px] text-white/65 mt-1">En pausa</span>}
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
    const c: Record<Filter, number> = { all: rows.length, needs_team: 0, tomas: 0, team: 0, awaiting_tomas: 0, paused: 0 };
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
  const shown = FILTERS.filter((f) => f.id === 'all' || f.id === filter || (counts[f.id] > 0 && (f.id !== 'tomas' || gisellaChats())));

  const selected = selectedId ? leads.find((l) => l.id === selectedId) || null : null;
  const open = (id: string | null) => router.replace(id ? `/portal/conversaciones?lead=${id}` : '/portal/conversaciones', { scroll: false });

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden md:px-6 md:py-5">
      <div className="mx-auto w-full max-w-[1560px] flex-1 min-h-0 md:rounded-2xl md:border md:border-[var(--portal-line)] bg-[var(--portal-surface)] overflow-hidden flex">
        {/* Lista */}
        <aside className={cn('w-full md:w-[330px] lg:w-[370px] shrink-0 flex flex-col md:border-r border-[var(--portal-line)] min-h-0', selected && 'hidden md:flex')} aria-label="Conversaciones">
          <div className="p-4 grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-[var(--portal-line)]">
            <div>
              <h1 className="text-2xl leading-tight font-semibold">Chats</h1>
              <p className="text-sm text-white/65 mt-0.5" role="status">{loading ? 'Cargando…' : counts.needs_team === 0 ? 'Nadie espera tu respuesta' : counts.needs_team === 1 ? '1 persona espera tu respuesta' : `${counts.needs_team} personas esperan tu respuesta`}</p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-white/65 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre, teléfono o mensaje" aria-label="Buscar conversaciones" className="w-full h-11 !pl-11 pr-3 rounded-full border text-[15px]" />
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar">
              {shown.map((f) => <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className="pn-chip">{f.label} <span className="tabular-nums opacity-75">{counts[f.id]}</span></button>)}
            </div>
          </div>

          {loading ? (
            <div className="p-4 space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : visible.length === 0 ? (
            <p className="p-6 text-center text-white/65">{rows.length === 0 ? 'Aún no hay conversaciones. Cuando alguien escriba al WhatsApp de admisiones, aparecerá aquí.' : query.trim() ? 'Nadie coincide con la búsqueda.' : 'Aquí no hay nadie ahora mismo.'}</p>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {waiting.length > 0 && <section aria-label="Esperan tu respuesta"><h2 className="px-4 pt-4 pb-1.5 text-sm font-semibold">Esperan tu respuesta</h2><ul>{waiting.map((l) => <Row key={l.id} lead={l} state="needs_team" active={l.id === selectedId} onOpen={() => open(l.id)} />)}</ul></section>}
              {rest.length > 0 && <section aria-label="Las demás">{waiting.length > 0 && <h2 className="px-4 pt-5 pb-1.5 text-sm font-semibold">Las demás</h2>}<ul>{rest.map((l) => <Row key={l.id} lead={l} state={conversationState(l)} active={l.id === selectedId} onOpen={() => open(l.id)} />)}</ul></section>}
            </div>
          )}
        </aside>

        {/* Chat */}
        <section className={cn('flex-1 min-w-0 flex flex-col min-h-0', !selected && 'hidden md:flex')} aria-label={selected ? `Chat con ${selected.name}` : 'Chat'}>
          {selected ? (
            <>
              <header className="flex items-center gap-3 px-3 md:px-4 py-2.5 border-b border-[var(--portal-line)]">
                <button type="button" onClick={() => open(null)} className="md:hidden w-11 h-11 -ml-1 rounded-full grid place-items-center cursor-pointer" aria-label="Volver a la lista"><ArrowLeft className="w-5 h-5" /></button>
                <div className="flex-1 min-w-0">
                  <p className="text-[17px] font-semibold truncate">{selected.name}</p>
                  <p className="text-sm text-white/65 truncate tabular-nums"><span aria-hidden="true">{phoneFlag(selected.phone)} </span>{selected.phone || 'Sin teléfono'}</p>
                </div>
                {selected.phone && <a href={`tel:${selected.phone}`} className="w-11 h-11 rounded-full grid place-items-center border border-[var(--portal-line-strong)] hover:border-[var(--signal)]" aria-label={`Llamar a ${selected.name}`}><Phone className="w-4 h-4" /></a>}
                <button type="button" onClick={() => setDetailOpen(true)} className="xl:!hidden pn-btn-ghost !h-11"><IdCard className="w-4 h-4" aria-hidden="true" /> Ficha</button>
              </header>
              <WhatsAppThread key={selected.id} leadId={selected.id} token={session?.access_token} onChange={refetch} fill />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState icon={<MessagesSquare className="w-6 h-6" />} title="Elige una conversación" text="Arriba de la lista está quien espera tu respuesta. Lo que escribas sale por WhatsApp desde el número de admisiones." />
            </div>
          )}
        </section>

        {selected && <aside aria-label={`Datos de ${selected.name}`} className="hidden xl:block w-[310px] shrink-0 border-l border-[var(--portal-line)] overflow-y-auto"><ChatSide key={selected.id} lead={selected} token={session?.access_token} onChange={refetch} onDetail={() => setDetailOpen(true)} /></aside>}
      </div>

      <LeadDetailModal lead={detailOpen ? selected : null} onClose={() => setDetailOpen(false)} accessToken={session?.access_token} onChange={refetch} allLeads={leads} onOpenLead={(id) => open(id)} cohorts={cohorts} />
    </div>
  );
}
