'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Bot, MessageCircle, Plus, UserX } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import { PIPELINE, passRate, reachCounts, sinceLabel, type Cohort, type LeadStatus, type Stage } from '@/lib/admissions';
import { leadChannel, leadInterest, statusMeta } from '@/components/portal/leadMeta';
import { STATE_LABEL, conversationState } from '@/lib/conversation';
import { cn } from '@/lib/utils';

/** Las tres fases del camino: cada etapa pertenece a una. El orden de PIPELINE manda. */
const PHASES: { title: string; text: string; stages: Stage[] }[] = [
  { title: 'Primer contacto', text: 'Le escribimos y contesta.', stages: ['new', 'contacted'] },
  { title: 'Llamada y admisión', text: 'Habla con admisiones y ve si encaja.', stages: ['call', 'admission'] },
  { title: 'Decisión y cierre', text: 'Decide, se matricula y paga.', stages: ['followup', 'enrolled', 'paid'] },
];

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/**
 * El proceso de admisión paso a paso, de arriba abajo: tres fases y, dentro, cada etapa numerada con su gente.
 * Cada paso dice cuántos hay y qué porcentaje llega desde el anterior. Las personas se arrastran de un paso a otro
 * (o se mueven con los botones de la tarjeta, que sirven en móvil y con teclado).
 */
export default function ProcessTimeline({
  leads,
  onMove,
  onOpen,
  onAdd,
  flashId,
}: {
  /** Leads ya con la etapa efectiva (incluye los cambios aún sin confirmar) */
  leads: Lead[];
  onMove: (lead: Lead, to: LeadStatus) => void;
  onOpen: (lead: Lead) => void;
  /** Abre «Añadir contacto» con esa etapa elegida */
  onAdd: (stage: Stage) => void;
  /** Lead que acaba de moverse: se resalta un momento */
  flashId: string | null;
  cohorts?: Cohort[];
}) {
  const reduce = useReducedMotion();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStatus | null>(null);

  const reach = useMemo(() => reachCounts(leads), [leads]);
  const byStage = useMemo(() => {
    const map = new Map<Stage, Lead[]>(PIPELINE.map((p) => [p.status, []]));
    for (const l of leads) map.get(l.status as Stage)?.push(l);
    // Lo que lleva más tiempo parado, primero: es lo que hay que mover
    for (const rows of map.values()) rows.sort((a, b) => Date.parse(a.updated_at || a.created_at) - Date.parse(b.updated_at || b.created_at));
    return map;
  }, [leads]);

  const drop = (to: LeadStatus) => {
    const lead = leads.find((l) => l.id === dragId);
    setDragId(null);
    setOverStage(null);
    if (lead && lead.status !== to) onMove(lead, to);
  };
  const dropProps = (to: LeadStatus) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragId) return;
      e.preventDefault();
      setOverStage(to);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage((cur) => (cur === to ? null : cur));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      drop(to);
    },
  });

  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 420, damping: 38 };

  return (
    <LayoutGroup>
      {/* Resumen: los siete pasos en una línea, con cuántos hay en cada uno */}
      <nav aria-label="Pasos del proceso" className="pn-stages">
        {PIPELINE.map((p, i) => (
          <a key={p.status} href={`#paso-${p.status}`} className="pn-stage">
            <span className="pn-stage-label">
              <span className="tabular-nums text-white/45">{i + 1}</span>
              {p.label}
            </span>
            <span className="pn-stage-count">{byStage.get(p.status)?.length ?? 0}</span>
          </a>
        ))}
      </nav>

      <div className="space-y-8">
        {PHASES.map((phase) => (
          <section key={phase.title} aria-labelledby={`fase-${phase.stages[0]}`} className="space-y-3">
            <div className="flex items-baseline gap-3 flex-wrap">
              <h2 id={`fase-${phase.stages[0]}`} className="text-lg font-semibold">{phase.title}</h2>
              <p className="text-sm text-white/55">{phase.text}</p>
            </div>

            <ol className="card-liquid divide-y divide-white/10 overflow-hidden">
              {phase.stages.map((stage) => {
                const i = PIPELINE.findIndex((p) => p.status === stage);
                const p = PIPELINE[i];
                const rows = byStage.get(stage) || [];
                const prev = i > 0 ? PIPELINE[i - 1].status : null;
                const next = i < PIPELINE.length - 1 ? PIPELINE[i + 1].status : null;
                const rate = prev ? passRate(reach[prev], reach[stage]) : null;
                const isOver = overStage === stage;
                return (
                  <li key={stage} id={`paso-${stage}`} className="scroll-mt-4 grid md:grid-cols-[230px_1fr]" aria-label={`Paso ${i + 1}, ${p.label}: ${rows.length}`}>
                    {/* El paso: número, nombre, para qué es y cuántos llegan */}
                    <div className="p-4 md:border-r border-white/10 flex md:flex-col gap-3 md:gap-2 items-start">
                      <span className={cn('w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-sm font-semibold tabular-nums border-2', rows.length > 0 ? 'border-[var(--signal)] text-[var(--signal)]' : 'border-[var(--portal-line-strong)] text-white/45')}>
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[15px] font-semibold leading-tight flex items-center gap-2">
                          <span className={cn('w-2 h-2 rounded-full', statusMeta(stage).dotColor)} aria-hidden="true" />
                          {p.label}
                          <span className="tabular-nums text-white/50 font-normal">{rows.length}</span>
                        </h3>
                        <p className="text-xs text-white/55 mt-0.5">{p.hint}</p>
                        {rate !== null && (
                          <p className="text-xs mt-1.5 text-white/55">
                            <span className="font-semibold text-[var(--signal)] tabular-nums">{rate}%</span> llega desde {statusMeta(prev!).label.toLowerCase()}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onAdd(stage)}
                        aria-label={`Añadir un contacto a ${p.label}`}
                        className="md:mt-1 inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[var(--portal-line-strong)] hover:border-[var(--signal)] hover:text-[var(--signal)] text-xs font-medium text-white/65 cursor-pointer transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Añadir</span>
                      </button>
                    </div>

                    {/* Su gente (zona donde soltar) */}
                    <div {...dropProps(stage)} className={cn('p-3 md:p-4 min-h-[88px] transition-colors', isOver ? 'bg-[var(--signal)]/10 outline outline-2 -outline-offset-4 outline-dashed outline-[var(--signal)]' : dragId ? 'bg-white/[0.02]' : '')}>
                      {rows.length === 0 ? (
                        <p className="h-full min-h-14 flex items-center justify-center text-xs text-white/45 rounded-xl border border-dashed border-[var(--portal-line-strong)]">
                          {dragId ? 'Suelta aquí' : 'Nadie en este paso'}
                        </p>
                      ) : (
                        <ul className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
                          <AnimatePresence initial={false}>
                            {rows.map((lead) => (
                              <PersonCard
                                key={lead.id}
                                lead={lead}
                                prev={prev}
                                next={next}
                                dragging={dragId === lead.id}
                                flash={flashId === lead.id}
                                spring={spring}
                                onOpen={() => onOpen(lead)}
                                onMove={(to) => onMove(lead, to)}
                                onDragStart={() => setDragId(lead.id)}
                                onDragEnd={() => {
                                  setDragId(null);
                                  setOverStage(null);
                                }}
                              />
                            ))}
                          </AnimatePresence>
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      {/* Mientras se arrastra: soltar aquí para descartar (fijo abajo, para tenerlo siempre a mano) */}
      <AnimatePresence>
        {dragId && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            {...dropProps('lost')}
            className={cn(
              'sticky bottom-4 z-20 flex items-center justify-center gap-2 rounded-2xl border border-dashed py-4 text-sm font-medium transition-colors bg-[var(--portal-surface)]',
              overStage === 'lost' ? 'border-red-400 bg-red-500/10 text-red-400' : 'border-[var(--portal-line-strong)] text-white/60'
            )}
          >
            <UserX className="w-4 h-4" aria-hidden="true" /> Suelta aquí para descartar
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}

function PersonCard({
  lead,
  prev,
  next,
  dragging,
  flash,
  spring,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  lead: Lead;
  prev: LeadStatus | null;
  next: LeadStatus | null;
  dragging: boolean;
  flash: boolean;
  spring: object;
  onOpen: () => void;
  onMove: (to: LeadStatus) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const interest = leadInterest(lead);
  const channel = leadChannel(lead);
  const since = sinceLabel(lead.updated_at || lead.created_at);
  const sub = lead.phone || lead.email || lead.company || '';
  const chat = conversationState(lead);
  const iconBtn = 'w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-[var(--signal)] hover:bg-[var(--signal)]/10 cursor-pointer transition-colors';

  return (
    <motion.li layout layoutId={lead.id} transition={spring} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: dragging ? 0.4 : 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} className="list-none min-w-0">
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', lead.id);
          e.dataTransfer.effectAllowed = 'move';
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        className={cn(
          'h-full rounded-xl p-3 bg-[var(--portal-surface-2)] border border-[var(--portal-line)] cursor-grab active:cursor-grabbing transition-[box-shadow,border-color] hover:border-[var(--signal)]',
          flash && '!border-[var(--signal)] shadow-[0_0_0_3px_rgba(0,99,230,0.18)]'
        )}
      >
        <button type="button" onClick={onOpen} className="w-full flex items-start gap-2.5 text-left cursor-pointer">
          <span className="pn-avatar !w-8 !h-8 !text-xs shrink-0" aria-hidden="true">{initials(lead.name)}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold truncate">{lead.name}</span>
            {sub && <span className="block text-xs text-white/55 truncate tabular-nums">{sub}</span>}
          </span>
          {since && <span className="text-[11px] text-white/45 shrink-0 pt-0.5">{since}</span>}
        </button>

        <div className="mt-2 flex items-center gap-2 text-xs text-white/55 min-w-0">
          <span className="truncate flex-1">{[interest, channel.label].filter(Boolean).join(' · ')}</span>
          {chat !== 'none' && (
            <span className={cn('pn-state', `pn-state-${chat}`)}>
              {chat === 'tomas' && <Bot className="w-3 h-3" aria-hidden="true" />}
              {STATE_LABEL[chat]}
            </span>
          )}
        </div>

        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-1">
          <div className="flex items-center gap-0.5">
            {prev && (
              <button type="button" onClick={() => onMove(prev)} aria-label={`Volver a ${statusMeta(prev).label}`} title={`Volver a ${statusMeta(prev).label}`} className={iconBtn}>
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {lead.phone && (
              <Link href={`/portal/conversaciones?lead=${lead.id}`} aria-label={`WhatsApp con ${lead.name}`} title="WhatsApp" className={iconBtn}>
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
          {next && (
            <button
              type="button"
              onClick={() => onMove(next)}
              className="inline-flex items-center gap-1 h-8 pl-3 pr-2 rounded-full text-xs font-semibold text-[var(--signal)] hover:bg-[var(--signal)]/10 cursor-pointer transition-colors min-w-0"
            >
              <span className="truncate">{statusMeta(next).label}</span> <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </motion.li>
  );
}
