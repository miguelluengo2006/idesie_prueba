'use client';

import { LeadMessages } from '@/components/portal/OutboxComposer';
import { whatsappDigits } from '@/lib/contact';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  GraduationCap,
  CalendarClock,
  CreditCard,
  ExternalLink,
  History,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  Phone,
  PhoneCall,
  ShoppingCart,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { formatCallDate, formatCallTime } from '@/lib/booking';
import { contactKeys, leadWaContext, statusMeta, statusOptions, timeAgo, leadOrigin } from '@/components/portal/leadMeta';
import WhatsAppMenu from '@/components/portal/WhatsAppMenu';
import WhatsAppThread from '@/components/portal/WhatsAppThread';
import InviteStudent from '@/components/portal/admissions/InviteStudent';
import { formatStartDate, type Cohort } from '@/lib/admissions';
import { cn } from '@/lib/utils';

interface LeadDetailModalProps {
  lead: Lead | null;
  onClose: () => void;
  accessToken: string | undefined;
  onChange: () => void;
  /** Todas las solicitudes: la ficha reúne las de la misma persona (mismo email o teléfono) */
  allLeads?: Lead[];
  /** Abre otra solicitud de la misma persona desde su historial */
  onOpenLead?: (id: string) => void;
  /** Convocatorias del máster, para asignar el lead a una */
  cohorts?: Cohort[];
}

const ANSWER_ROWS: { key: 'budget' | 'timeline'; label: string }[] = [
  { key: 'budget', label: 'Presupuesto' },
  { key: 'timeline', label: 'Cuándo empezar' },
];

type Tab = 'resumen' | 'whatsapp' | 'historial';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

const isPaid = (l: Lead) => !!l.answers?.order && l.answers.order.livemode !== false;

export default function LeadDetailModal({ lead, onClose, accessToken, onChange, allLeads, onOpenLead, cohorts }: LeadDetailModalProps) {
  const [tab, setTab] = useState<Tab>('resumen');
  const [notes, setNotes] = useState('');
  // Las acciones rápidas añaden notas solas: si no estás escribiendo, la caja se pone al día
  const [notesDirty, setNotesDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEscapeKey(!!lead, onClose);

  useEffect(() => {
    setTab('resumen');
    setNotes(lead?.notes || '');
    setNotesDirty(false);
    setConfirmDelete(false);
    setError(null);
    setCopied(false);
  }, [lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!notesDirty) setNotes(lead?.notes || '');
  }, [lead?.notes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Todo lo de la misma persona: solicitudes, llamadas y compras
  const related = useMemo(() => {
    if (!lead) return [];
    const mine = new Set(contactKeys(lead));
    const others = (allLeads || []).filter((l) => l.id !== lead.id && contactKeys(l).some((k) => mine.has(k)));
    return [lead, ...others].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [lead, allLeads]);

  const stats = useMemo(() => {
    let spent = 0;
    let purchases = 0;
    let calls = 0;
    for (const l of related) {
      if (isPaid(l)) {
        purchases += 1;
        spent += Math.max(0, (l.answers!.order!.amount_eur || 0) - (l.answers!.order!.refunded_eur || 0));
      }
      if (l.kind === 'call' && l.status !== 'lost') calls += 1;
    }
    return { spent, purchases, calls, requests: related.length };
  }, [related]);

  if (!lead) return null;

  const isCall = !!lead.call_at;
  const isLanding = lead.source === 'landing';
  const order = lead.answers?.order;
  const meta = statusMeta(lead.status, lead.kind);
  const phoneDigits = whatsappDigits(lead.phone);
  const hasAnswers = !!lead.answers && (!!lead.answers.needs?.length || !!lead.answers.budget || !!lead.answers.timeline);
  const utmEntries = Object.entries(lead.answers?.utm || {});

  const updateLead = async (updates: Record<string, any>) => {
    if (!accessToken) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(updates),
      });
      if (res.ok) onChange();
      else setError('No se pudo guardar el cambio');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!accessToken) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } });
      if (res.ok) {
        onChange();
        onClose();
      } else {
        setError('No se pudo eliminar');
      }
    } finally {
      setDeleting(false);
    }
  };

  const TABS: { value: Tab; label: string; icon: typeof UserRound; badge?: number }[] = [
    { value: 'resumen', label: 'Resumen', icon: UserRound },
    { value: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { value: 'historial', label: 'Historial', icon: History, badge: related.length > 1 ? related.length : undefined },
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 flex items-end sm:items-stretch sm:justify-end" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-detail-title"
        className="card-liquid rounded-t-3xl sm:rounded-none sm:rounded-l-3xl w-full sm:max-w-xl h-[94dvh] sm:h-auto flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera de la ficha */}
        <div className="px-5 pt-5 pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center font-kinetic text-lg text-[var(--signal)] bg-[var(--signal)]/10 border border-[var(--portal-line-strong)]">
              {initials(lead.name)}
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="lead-detail-title" className="font-kinetic uppercase text-lg leading-tight truncate">{lead.name}</h2>
              {lead.company && <p className="text-xs text-white/50 flex items-center gap-1 mt-0.5 truncate"><Building2 className="w-3 h-3 shrink-0" />{lead.company}</p>}
              <div className="flex flex-wrap gap-1.5 mt-2">
                <span className={cn('px-2.5 py-0.5 text-xs rounded-full inline-flex items-center gap-1.5', meta.badgeClass)}>
                  <span className={cn('w-1.5 h-1.5 rounded-full', meta.dotColor)} />
                  {isCall ? 'Llamada · ' : ''}{meta.label}
                </span>
                {isLanding && (
                  <span className="px-2.5 py-0.5 text-xs rounded-full inline-flex items-center gap-1.5 border border-white/15 text-white/60"><Megaphone className="w-3 h-3" /> Landing</span>
                )}
                {lead.answers?.pack?.id === 'welcome' && (
                  <span className="px-2.5 py-0.5 text-xs rounded-full border border-[var(--signal)]/40 text-[var(--signal)]">Pack de Bienvenida</span>
                )}
              </div>
            </div>
            <button onClick={onClose} className="text-white/40 hover:text-white cursor-pointer" aria-label="Cerrar">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cifras del cliente */}
          <dl className="grid grid-cols-3 gap-2 mt-4">
            {[
              { label: 'Gastado', value: `${stats.spent.toLocaleString('es-ES')} €`, accent: stats.spent > 0 },
              { label: 'Compras', value: String(stats.purchases), accent: false },
              { label: 'Llamadas', value: String(stats.calls), accent: false },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-widest text-white/40">{s.label}</dt>
                <dd className={cn('text-lg font-semibold tabular-nums', s.accent && 'text-[var(--signal)]')}>{s.value}</dd>
              </div>
            ))}
          </dl>

          {/* Contacto rápido */}
          <div className="grid grid-cols-3 gap-2 mt-3">
            {lead.phone ? (
              <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-[var(--portal-line-strong)] py-2 text-xs font-medium"><Phone className="w-3.5 h-3.5" />Llamar</a>
            ) : <span className="rounded-xl border border-white/5 py-2 text-xs text-white/25 flex items-center justify-center gap-1.5"><Phone className="w-3.5 h-3.5" />Sin teléfono</span>}
            {lead.phone && phoneDigits.length >= 8 ? (
              <WhatsAppMenu phone={lead.phone} name={lead.name} status={lead.status} context={leadWaContext(lead, cohorts)} variant="button" className="!h-auto !rounded-xl !py-2 !border-white/10 w-full"
                onSent={(motivo) => {
                  if (!accessToken) return;
                  fetch(`/api/leads/${lead.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
                    body: JSON.stringify({ action: 'whatsapp', detail: motivo }),
                  })
                    .then(() => onChange?.())
                    .catch(() => {});
                }}
              />
            ) : <span className="rounded-xl border border-white/5 py-2 text-xs text-white/25 flex items-center justify-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" />WhatsApp</span>}
            {lead.email ? (
              <a href={`mailto:${lead.email}`} className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-[var(--portal-line-strong)] py-2 text-xs font-medium"><Mail className="w-3.5 h-3.5" />Email</a>
            ) : <span className="rounded-xl border border-white/5 py-2 text-xs text-white/25 flex items-center justify-center gap-1.5"><Mail className="w-3.5 h-3.5" />Sin email</span>}
          </div>
        </div>

        {/* Pestañas */}
        <div className="flex border-b border-white/10 shrink-0" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-medium cursor-pointer border-b-2 -mb-px transition-colors',
                tab === t.value ? 'border-[var(--signal)] text-white' : 'border-transparent text-white/45 hover:text-white'
              )}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
              {t.badge ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--signal)] text-black text-[10px] font-bold flex items-center justify-center">{t.badge}</span> : null}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'resumen' && (
            <>
              {!order && lead.answers?.cart && (
                <div className="rounded-xl border border-yellow-400/30 bg-yellow-400/[0.06] p-4">
                  <div className="text-sm font-medium flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-yellow-400" />Carrito sin pagar · {lead.answers.cart.total_eur.toLocaleString('es-ES')} € (IVA incluido)</div>
                  <ul className="mt-1 space-y-0.5 text-xs text-white/60">
                    {lead.answers.cart.items.map((it) => (
                      <li key={it.pack_id} className="flex justify-between gap-3">
                        <span className="min-w-0">{it.qty > 1 ? `${it.qty} × ` : ''}{it.name}</span>
                        <span className="tabular-nums shrink-0">{it.total_eur.toLocaleString('es-ES')} €</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {order && (
                <div className="rounded-xl border border-[var(--signal)]/30 bg-[var(--signal)]/[0.06] p-4 flex items-start gap-3">
                  <CreditCard className="w-5 h-5 text-[var(--signal)] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">Pagado · {order.amount_eur.toLocaleString('es-ES')} € (IVA incluido){order.mode === 'subscription' ? ' al mes' : ''}</div>
                    {order.items && order.items.length > 0 ? (
                      <ul className="mt-1 space-y-0.5 text-xs text-white/60">
                        {order.items.map((it) => (
                          <li key={it.pack_id} className="flex justify-between gap-3">
                            <span className="min-w-0">{it.qty > 1 ? `${it.qty} × ` : ''}{it.name}</span>
                            <span className="tabular-nums shrink-0">{it.total_eur.toLocaleString('es-ES')} €</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-xs text-white/50 mt-0.5">{order.pack_name}</div>
                    )}
                    {!order.livemode && <div className="text-xs text-white/40 mt-0.5">Modo prueba</div>}
                  </div>
                </div>
              )}

              {isCall && (
                <div className="rounded-xl border border-blue-400/30 bg-blue-400/[0.06] p-4 flex items-center gap-3">
                  <CalendarClock className="w-5 h-5 text-blue-400 shrink-0" />
                  <div>
                    <div className="text-sm">{formatCallDate(lead.call_at!, { withYear: true })}</div>
                    <div className="font-kinetic text-blue-400">{formatCallTime(lead.call_at!)} <span className="text-xs text-white/40 font-sans">· horario de Madrid · 30 min</span></div>
                  </div>
                </div>
              )}

              <LeadMessages key={lead.id} leadId={lead.id} token={accessToken} onSent={async () => { await onChange?.(); }} />

              <div>
                <div className="block text-xs uppercase tracking-widest text-white/40 mb-2">Estado</div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Estado">
                  {statusOptions(lead.kind).map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => updateLead({ status: opt.value })}
                      disabled={saving}
                      aria-pressed={lead.status === opt.value}
                      className={cn(
                        'px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 border',
                        lead.status === opt.value ? 'portal-cta border-transparent' : 'border-white/15 text-white/60 hover:text-white hover:border-[var(--portal-line-strong)]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {cohorts && cohorts.length > 0 && (
                <div>
                  <label htmlFor="lead-cohort" className="block text-xs uppercase tracking-widest text-white/40 mb-2">Convocatoria</label>
                  <select
                    id="lead-cohort"
                    value={lead.cohort_id || ''}
                    disabled={saving}
                    onChange={(e) => updateLead({ cohort_id: e.target.value || null })}
                    className="w-full sm:w-auto sm:min-w-64 h-10 rounded-xl border border-white/15 bg-transparent pl-3 pr-8 text-sm cursor-pointer disabled:opacity-50"
                  >
                    <option value="">Sin convocatoria</option>
                    {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name} · {formatStartDate(c.starts_at)}</option>)}
                  </select>
                </div>
              )}

              {hasAnswers && lead.answers && (
                <div>
                  <div className="block text-xs uppercase tracking-widest text-white/40 mb-2">Respuestas previas</div>
                  <dl className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-white/40 mb-1.5">Necesita</dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {lead.answers.waitlist === 'online' && <span className="px-2.5 py-0.5 rounded-full bg-[var(--signal)] text-[var(--signal-ink)] text-xs font-semibold">Lista de espera del online</span>}
                        {lead.answers.needs?.length ? (
                          lead.answers.needs.map((n) => <span key={n} className="px-2.5 py-0.5 rounded-full border border-white/15 text-xs text-white/70">{n}</span>)
                        ) : (
                          <span className="text-white/30">—</span>
                        )}
                      </dd>
                    </div>
                    {ANSWER_ROWS.map((row) => (
                      <div key={row.key}>
                        <dt className="text-xs text-white/40">{row.label}</dt>
                        <dd className="text-white/80">{lead.answers?.[row.key] || <span className="text-white/30">—</span>}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {(lead.answers?.origin || utmEntries.length > 0) && (
                <div>
                  <div className="block text-xs uppercase tracking-widest text-white/40 mb-2">De dónde viene</div>
                  <dl className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-1 text-sm">
                    <div className="flex gap-3">
                      <dt className="text-white/40 w-28 shrink-0">Canal</dt>
                      <dd className="text-white/90 font-medium">{leadOrigin(lead)}</dd>
                    </div>
                    {lead.answers?.origin?.landing && (
                      <div className="flex gap-3">
                        <dt className="text-white/40 w-28 shrink-0">Entró por</dt>
                        <dd className="text-white/80 break-all">{lead.answers.origin.landing}</dd>
                      </div>
                    )}
                    {lead.answers?.origin?.page && (
                      <div className="flex gap-3">
                        <dt className="text-white/40 w-28 shrink-0">Lo pidió en</dt>
                        <dd className="text-white/80 break-all">{lead.answers.origin.page}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              {utmEntries.length > 0 && (
                <div>
                  <div className="block text-xs uppercase tracking-widest text-white/40 mb-2">Origen del anuncio</div>
                  <dl className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-1 text-sm">
                    {utmEntries.map(([key, value]) => (
                      <div key={key} className="flex gap-3">
                        <dt className="text-white/40 w-28 shrink-0 truncate">{key}</dt>
                        <dd className="text-white/80 break-all">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {!(isCall && !lead.message) && (
                <div>
                  <div className="block text-xs uppercase tracking-widest text-white/40 mb-2">{lead.answers?.pack ? 'Datos del pedido' : isLanding ? '¿Qué le interesa?' : 'Mensaje'}</div>
                  <p className="text-sm text-white/70 leading-relaxed whitespace-pre-wrap rounded-xl border border-white/10 bg-white/[0.03] p-4">{lead.message}</p>
                </div>
              )}

              <div>
                <label htmlFor="lead-notes" className="block text-xs uppercase tracking-widest text-white/40 mb-2">Notas internas</label>
                <textarea
                  id="lead-notes"
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setNotesDirty(true);
                  }}
                  onBlur={() => {
                    if (notes !== (lead.notes || '')) updateLead({ notes });
                    setNotesDirty(false);
                  }}
                  rows={3}
                  placeholder="Anotaciones para el equipo — solo visibles aquí"
                  className="w-full px-4 py-2.5 rounded-xl border border-white/15 text-white placeholder:text-gray-500 outline-none resize-none text-sm"
                />
              </div>

              {!isCall && (
                <div className="rounded-xl border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium flex items-center gap-2"><GraduationCap className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" />Espacio de alumno</p>
                    <p className="text-xs text-white/50 mt-0.5">Para que suba la documentación y pague la reserva de plaza.</p>
                  </div>
                  <button type="button" onClick={() => setInviteOpen(true)} className="pn-btn-ghost !min-h-9 text-xs">Invitar</button>
                </div>
              )}
              {inviteOpen && (
                <InviteStudent
                  token={accessToken}
                  cohorts={cohorts || []}
                  lead={{ id: lead.id, name: lead.name || '', email: lead.email || '', phone: lead.phone || '', cohortId: lead.cohort_id ?? null, online: /online/i.test(lead.answers?.needs?.[0] || '') }}
                  onClose={() => setInviteOpen(false)}
                  onDone={(appId) => {
                    setInviteOpen(false);
                    window.location.assign(`/portal/solicitudes?open=${appId}`);
                  }}
                />
              )}

              <div className="text-white/30 text-xs">Recibida el {new Date(lead.created_at).toLocaleString('es-ES')}</div>

              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

              <div className="flex justify-end pt-1">
                {confirmDelete ? (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-white/50">¿Eliminar definitivamente?</span>
                    <button onClick={() => setConfirmDelete(false)} className="text-white/50 hover:text-white cursor-pointer">Cancelar</button>
                    <button onClick={handleDelete} disabled={deleting} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors cursor-pointer disabled:opacity-50">
                      {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Sí, eliminar
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setConfirmDelete(true)} className="flex items-center gap-2 px-3 py-2 text-sm text-white/40 hover:text-red-400 transition-colors cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                    Eliminar {isCall ? 'llamada' : 'solicitud'}
                  </button>
                )}
              </div>
            </>
          )}

          {tab === 'whatsapp' && <WhatsAppThread leadId={lead.id} token={accessToken} onChange={onChange} />}

          {tab === 'historial' && (
            <ol className="relative space-y-3 pl-5 before:absolute before:left-[7px] before:top-1 before:bottom-1 before:w-px before:bg-[var(--portal-line-strong)]">
              {related.map((l) => {
                const m = statusMeta(l.status, l.kind);
                const o = l.answers?.order;
                const Icon = o ? CreditCard : l.kind === 'call' || l.call_at ? PhoneCall : l.source === 'cart' ? ShoppingCart : UserRound;
                const label = o
                  ? `Compra · ${o.pack_name}`
                  : l.call_at
                    ? `Llamada · ${formatCallDate(l.call_at)} ${formatCallTime(l.call_at)}`
                    : l.source === 'cart'
                      ? 'Carrito sin pagar'
                      : l.answers?.pack?.id === 'welcome'
                        ? 'Pack de Bienvenida'
                        : 'Solicitud';
                const current = l.id === lead.id;
                return (
                  <li key={l.id} className="relative">
                    <span className={cn('absolute -left-5 top-3 w-3.5 h-3.5 rounded-full border-2 bg-black', current ? 'border-[var(--signal)]' : 'border-white/30')} />
                    <button
                      onClick={() => (current ? setTab('resumen') : onOpenLead?.(l.id))}
                      className="w-full text-left rounded-xl border border-white/10 bg-white/[0.03] hover:border-[var(--portal-line-strong)] px-3.5 py-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium flex items-center gap-2 min-w-0"><Icon className="w-4 h-4 shrink-0 text-[var(--signal)]" /><span className="truncate">{label}</span></span>
                        <span className={cn('px-2 py-0.5 text-[11px] rounded-full shrink-0', m.badgeClass)}>{m.label}</span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs text-white/40">
                        <span>{timeAgo(l.created_at)}{current ? ' · abierta' : ''}</span>
                        {o && <span className="tabular-nums text-green-400">{o.amount_eur.toLocaleString('es-ES')} €</span>}
                      </div>
                    </button>
                  </li>
                );
              })}
              {related.length === 1 && <p className="text-xs text-white/40 pt-1">Es la única solicitud de esta persona. Si vuelve a escribir o compra con el mismo email o teléfono, aparecerá aquí.</p>}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
