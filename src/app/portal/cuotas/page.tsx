'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Copy, ExternalLink, Loader2, Plus } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import Modal from '@/components/portal/Modal';
import { EmptyState, MoreMenu, Page, Skeleton } from '@/components/portal/ui';
import { formatEur, toCents } from '@/lib/shop';
import { ACCESS_LABEL, MAX_COUNT, ONLINE_PLAN, addDays, buildSchedule, closeDate, formatDay, installmentName, isDay, nextInstallment, planTotals, type Installment, type PlanAccess, type PlanStatus } from '@/lib/installments';
import { cn } from '@/lib/utils';

interface PlanRow {
  id: string; url: string; firstName: string; lastName: string; email: string; phone: string; program: string; status: PlanStatus; access: PlanAccess; log: string;
  installments: Installment[]; overdue: number; shouldClose: boolean; shouldOpen: boolean;
}
interface Reservation { orderId: string; number: string; firstName: string; lastName: string; email: string; phone: string; paidAt: string | null; remainingEur: number; paidEur: number }
interface Data { plans: PlanRow[]; reservations: Reservation[]; today: string; moodle: boolean; autoAccess: boolean }

const inputCls = 'w-full min-h-11 rounded-xl bg-white/[0.05] border border-[var(--portal-line-strong)] px-3.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--signal)]';
const lblCls = 'block text-xs font-medium text-white/60 mb-1.5';
const btn = 'min-h-11 px-4 rounded-xl text-sm border border-[var(--portal-line-strong)] text-white/80 hover:text-white hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer inline-flex items-center gap-2';
const cta = 'portal-cta min-h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer';
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'short' });

function NewPlan({ from, today, token, onDone, onClose }: { from: Reservation | null; today: string; token?: string; onDone: (msg: string) => void; onClose: () => void }) {
  const [f, setF] = useState({ firstName: from?.firstName ?? '', lastName: from?.lastName ?? '', email: from?.email ?? '', phone: from?.phone ?? '', initial: String(Math.max(0, ONLINE_PLAN.initialEur - (from?.paidEur ?? 0))), monthly: String(ONLINE_PLAN.monthlyEur), months: ONLINE_PLAN.months, single: String(ONLINE_PLAN.upfrontEur - (from?.paidEur ?? 0)), firstDue: today });
  const [mode, setMode] = useState<'plazos' | 'unico'>('plazos');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const num = (s: string) => Number(s.replace(',', '.'));
  const split = mode === 'plazos';
  const initial = split ? num(f.initial || '0') : 0;
  const count = split ? f.months : 1;
  const total = split ? Math.round((initial + num(f.monthly) * count) * 100) / 100 : num(f.single);
  const ok = Number.isFinite(total) && initial >= 0 && total > initial && isDay(f.firstDue);
  const list = ok ? buildSchedule(toCents(total), count, f.firstDue, toCents(initial)) : [];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const r = await crm<{ emailed: boolean }>(token, '/api/installments', { method: 'POST', body: { firstName: f.firstName, lastName: f.lastName, email: f.email, phone: f.phone, firstDue: f.firstDue, count, totalEur: total, initialEur: initial, orderId: from?.orderId } });
      onDone(r.emailed ? `Plan creado y enviado a ${f.email}.` : 'Plan creado, pero el correo no ha salido. Copia el enlace y envíaselo tú.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear');
      setSaving(false);
    }
  };

  return (
    <Modal title={from ? `Plan para ${from.firstName} ${from.lastName}` : 'Nuevo plan de pago'} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-4">
        {!from && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={lblCls} htmlFor="pl-fn">Nombre</label><input id="pl-fn" className={inputCls} value={f.firstName} onChange={set('firstName')} required /></div>
            <div><label className={lblCls} htmlFor="pl-ln">Apellidos</label><input id="pl-ln" className={inputCls} value={f.lastName} onChange={set('lastName')} /></div>
            <div><label className={lblCls} htmlFor="pl-em">Email (el mismo que use en el campus)</label><input id="pl-em" type="email" className={inputCls} value={f.email} onChange={set('email')} required /></div>
            <div><label className={lblCls} htmlFor="pl-ph">Teléfono</label><input id="pl-ph" type="tel" className={inputCls} value={f.phone} onChange={set('phone')} /></div>
          </div>
        )}
        <div className="pn-seg justify-self-start" role="group" aria-label="Forma de pago">
          <button type="button" aria-pressed={split} onClick={() => setMode('plazos')} className="pn-seg-btn">A plazos</button>
          <button type="button" aria-pressed={!split} onClick={() => setMode('unico')} className="pn-seg-btn">De una vez</button>
        </div>
        {from && from.paidEur > 0 && <p className="text-sm text-white/65">Ya ha pagado {formatEur(toCents(from.paidEur))} de reserva{split ? ', descontados del pago inicial' : ', ya descontados'}.</p>}
        <div className={cn('grid gap-4', split ? 'grid-cols-2 sm:grid-cols-4' : 'sm:grid-cols-2')}>
          {split ? (
            <>
              <div><label className={lblCls} htmlFor="pl-in">Pago inicial (€)</label><input id="pl-in" inputMode="decimal" className={inputCls} value={f.initial} onChange={set('initial')} required /></div>
              <div><label className={lblCls} htmlFor="pl-mo">Cuota al mes (€)</label><input id="pl-mo" inputMode="decimal" className={inputCls} value={f.monthly} onChange={set('monthly')} required /></div>
              <div>
                <label className={lblCls} htmlFor="pl-ct">Meses</label>
                <select id="pl-ct" className={inputCls} value={f.months} onChange={(e) => setF((x) => ({ ...x, months: Number(e.target.value) }))}>
                  {Array.from({ length: MAX_COUNT }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </>
          ) : (
            <div><label className={lblCls} htmlFor="pl-si">Importe que queda por pagar (€)</label><input id="pl-si" inputMode="decimal" className={inputCls} value={f.single} onChange={set('single')} required /></div>
          )}
          <div><label className={lblCls} htmlFor="pl-fd">Primer pago</label><input id="pl-fd" type="date" min={today} className={inputCls} value={f.firstDue} onChange={set('firstDue')} required /></div>
        </div>
        {list.length > 0 && (
          <p className="rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-white/75">
            {list.length === 1
              ? `Un pago de ${formatEur(list[0].amountCents)} el ${formatDay(list[0].dueDate)}.`
              : `${initial > 0 ? `${formatEur(list[0].amountCents)} el ${formatDay(list[0].dueDate)} y ` : ''}${count} ${count === 1 ? 'cuota' : 'cuotas'} de ${formatEur(list[list.length - 1].amountCents)}, hasta el ${formatDay(list[list.length - 1].dueDate)}. En total, ${formatEur(toCents(total))}.`}
          </p>
        )}
        {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-xl text-sm text-white/70 hover:text-white cursor-pointer">Cancelar</button>
          <button type="submit" disabled={saving || !ok} className={cta}>{saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Crear y enviar por correo</button>
        </div>
      </form>
    </Modal>
  );
}

function Extend({ i, today, onSave, onClose }: { i: Installment; today: string; onSave: (until: string) => void; onClose: () => void }) {
  const base = closeDate(i) > today ? closeDate(i) : today;
  const [until, setUntil] = useState(addDays(base, 7));
  return (
    <Modal title="Dar más días" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onSave(until); }}>
        <div>
          <label className={lblCls} htmlFor="ex-d">El acceso no se cierra hasta el</label>
          <input id="ex-d" type="date" min={addDays(base, 1)} max={addDays(today, 60)} className={inputCls} value={until} onChange={(e) => setUntil(e.target.value)} required />
        </div>
        <p className="text-sm text-white/60">Tres días antes recibirá un último aviso.</p>
        <div className="flex justify-end"><button type="submit" className={cta}>Guardar</button></div>
      </form>
    </Modal>
  );
}

const FILTERS = [{ id: 'todo', label: 'Por resolver' }, { id: 'active', label: 'Activos' }, { id: 'done', label: 'Terminados' }] as const;
const claimed = (p: PlanRow) => p.installments.find((i) => i.status === 'claimed');
const needsTeam = (p: PlanRow) => p.shouldClose || p.shouldOpen || (p.status === 'active' && (!!claimed(p) || p.overdue > 0));

export default function CuotasPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('active');
  const [open, setOpen] = useState<string | null>(null);
  // /portal/cuotas?open=<plan>: desde la tarjeta del alumno
  useEffect(() => { setOpen(new URLSearchParams(window.location.search).get('open')); }, []);
  const [creating, setCreating] = useState<Reservation | 'new' | null>(null);
  const [extending, setExtending] = useState<{ plan: PlanRow; i: Installment } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await crm<Data>(token, '/api/installments')); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar'); }
  }, [token]);
  useEffect(() => { if (token) load(); }, [token, load]);

  const act = async (p: PlanRow, body: { action: string; installmentId?: string; until?: string }, confirm?: string) => {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);
    setNotice(null);
    try {
      const r = await crm<{ message?: string }>(token, `/api/installments/${p.id}`, { method: 'PATCH', body });
      setNotice(r.message ?? null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar'); }
    finally { setBusy(false); }
  };
  const copy = async (p: PlanRow) => {
    try { await navigator.clipboard.writeText(p.url); setNotice('Enlace copiado.'); }
    catch { setNotice(p.url); }
  };

  const plans = data?.plans ?? [];
  const pendingCount = plans.filter(needsTeam).length;
  const shown = plans.filter((p) => (filter === 'todo' ? needsTeam(p) : filter === 'active' ? p.status === 'active' : p.status !== 'active'));
  const collected = plans.reduce((s, p) => s + planTotals(p.installments).paidCents, 0);

  return (
    <Page title="Cuotas" subtitle={data ? `${plans.filter((p) => p.status === 'active').length} planes activos · ${formatEur(collected)} cobrados` : undefined} actions={<button onClick={() => setCreating('new')} disabled={!data} className={cta}><Plus className="w-4 h-4" aria-hidden="true" />Nuevo plan</button>}>
      {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-white/[0.06] text-white/85 px-4 py-3 text-sm break-all">{notice}</p>}
      {data && !data.autoAccess && (
        <p className="text-sm text-white/60">{data.moodle ? 'El cierre por impago es manual: te avisamos por Telegram y lo cierras aquí.' : 'El campus aún no está conectado. Te avisamos cuando toque cerrar o abrir un acceso, y tienes que cambiarlo también en Moodle.'}</p>
      )}

      {data && data.reservations.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-[17px] font-semibold">Reservas pagadas sin plan</h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.reservations.map((r) => (
              <li key={r.orderId} className="card-liquid p-4 flex flex-wrap items-center gap-3">
                <span className="min-w-0 flex-1 basis-48"><span className="block text-sm truncate">{r.firstName} {r.lastName}</span><span className="block text-xs text-white/55">{r.number} · le quedan {formatEur(toCents(r.remainingEur))}</span></span>
                <button className={cta} onClick={() => setCreating(r)}>Crear plan</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar planes">
        {FILTERS.map((f) => (
          <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={cn('min-h-11 px-4 rounded-full text-xs font-medium cursor-pointer transition-colors', filter === f.id ? 'bg-[var(--signal)] text-black' : 'bg-white/[0.06] text-white/65 hover:text-white')}>
            {f.label}{f.id === 'todo' && pendingCount > 0 ? ` (${pendingCount})` : ''}
          </button>
        ))}
      </div>
      <div>
        {!data ? (
          <div className="grid gap-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
        ) : shown.length === 0 ? (
          <EmptyState icon={<CalendarClock className="w-6 h-6" />} title={filter === 'todo' ? 'Nada por resolver' : 'Sin planes'} text={filter === 'todo' ? 'Aquí salen los retrasos, los pagos por confirmar y los accesos por abrir o cerrar.' : 'Crea un plan y el alumno recibe por correo su enlace para pagar.'} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => {
              const t = planTotals(p.installments);
              const next = nextInstallment(p.installments);
              const review = claimed(p);
              const alert = review ? 'Dice que ya ha pagado' : p.shouldClose ? 'Toca cerrar el acceso' : p.shouldOpen ? 'Toca abrir el acceso' : p.overdue > 0 && p.status === 'active' ? `${p.overdue} sin pagar` : null;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpen(p.id)} className={cn('card-liquid w-full h-full p-5 text-left cursor-pointer', alert && '!border-[var(--signal)]')}>
                    <span className="block text-base font-semibold break-words">{p.firstName} {p.lastName}</span>
                    <span className="block text-sm text-white/65">{p.status === 'cancelled' ? 'Cancelado' : next ? `Próxima: ${formatEur(next.amountCents)} el ${short(next.dueDate)}` : 'Todo pagado'}</span>
                    <span className="mt-4 flex gap-1" aria-hidden="true">
                      {p.installments.map((i) => <span key={i.id} className={cn('h-2 flex-1 rounded-full', i.status === 'paid' ? 'bg-[var(--signal)]' : i.status === 'claimed' ? 'bg-[var(--signal)]/40' : i.status === 'pending' && i.dueDate < data.today ? 'bg-[var(--danger)]' : 'bg-[var(--portal-surface-3)]')} />)}
                    </span>
                    <span className="mt-3 flex items-center justify-between gap-3 text-sm">
                      <span className="tabular-nums text-white/65">{t.paidCount} de {t.count} pagos hechos</span>
                      <span className={cn('font-medium', alert && 'text-[var(--signal)]')}>{alert ?? ACCESS_LABEL[p.access]}</span>
                    </span>
                  </button>
                  {open === p.id && (
                    <Modal title={`${p.firstName} ${p.lastName}`} onClose={() => setOpen(null)} wide>
                    {error && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{error}</p>}
                    {notice && <p role="status" className="mb-3 text-sm break-all">{notice}</p>}
                    <div className="grid gap-4 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="text-white/70 min-w-0"><p className="break-all"><a href={`mailto:${p.email}`} className="underline">{p.email}</a></p>{p.phone && <p>{p.phone}</p>}<p className="mt-1">{ACCESS_LABEL[p.access]} · {formatEur(t.paidCents)} de {formatEur(t.totalCents)}</p></div>
                        <div className="flex gap-2">
                          <button className={btn} onClick={() => copy(p)}><Copy className="w-4 h-4" aria-hidden="true" />Copiar enlace</button>
                          <MoreMenu items={[
                            { label: 'Ver como el alumno', icon: <ExternalLink className="w-4 h-4" />, onSelect: () => window.open(p.url, '_blank', 'noopener') },
                            ...(p.access === 'open'
                              ? [{ label: 'Cerrar acceso', danger: true, disabled: busy, onSelect: () => act(p, { action: 'close_access' }, `¿Cerrar el acceso de ${p.firstName}? Se conservan sus notas y su progreso.${next ? ' Le avisaremos por correo.' : ''}`) }]
                              : [{ label: 'Abrir acceso', disabled: busy, onSelect: () => act(p, { action: 'open_access' }, `¿Abrir el acceso de ${p.firstName}?`) }]),
                            ...(p.status === 'active' ? [{ label: 'Cancelar plan', danger: true, disabled: busy, onSelect: () => act(p, { action: 'cancel' }, `¿Cancelar el plan de ${p.firstName}? Dejará de recibir avisos y no podrá pagar desde su enlace.`) }] : []),
                          ]} />
                        </div>
                      </div>

                      {next && p.status === 'active' && (
                        <div className="rounded-xl bg-white/[0.04] p-4 grid gap-3">
                          <p>{review ? `Dice que ha pagado: ${installmentName(review.position, p.installments)}. Compruébalo en Flywire antes de confirmar.` : `${installmentName(next.position, p.installments)}: ${formatEur(next.amountCents)}, ${next.dueDate < data.today ? 'venció' : 'vence'} el ${formatDay(next.dueDate)}.${p.overdue > 0 && p.access === 'open' ? ` El acceso se cierra el ${formatDay(closeDate(next))}.` : ''}`}</p>
                          <div className="flex flex-wrap gap-2">
                            {review ? (
                              <>
                                <button disabled={busy} className={cta} onClick={() => act(p, { action: 'mark_paid', installmentId: review.id }, `¿Confirmas que has recibido los ${formatEur(review.amountCents)}?`)}>Confirmar pago</button>
                                <button disabled={busy} className={btn} onClick={() => act(p, { action: 'reject_claim', installmentId: review.id }, '¿El pago no ha llegado? La cuota vuelve a quedar pendiente.')}>No ha llegado</button>
                              </>
                            ) : (
                              <>
                                {p.shouldClose && <button disabled={busy} className={cta} onClick={() => act(p, { action: 'close_access' }, `¿Cerrar el acceso de ${p.firstName}? Se conservan sus notas y su progreso. Le avisaremos por correo.`)}>Cerrar acceso</button>}
                                <button disabled={busy} className={btn} onClick={() => act(p, { action: 'mark_paid', installmentId: next.id }, `¿Confirmas que has recibido los ${formatEur(next.amountCents)}? Le enviaremos el recibo.`)}>Marcar pagada</button>
                                {p.overdue > 0 && <button disabled={busy} className={btn} onClick={() => setExtending({ plan: p, i: next })}>Dar más días</button>}
                              </>
                            )}
                          </div>
                        </div>
                      )}
                      {p.shouldOpen && <button disabled={busy} className={cn(cta, 'justify-self-start')} onClick={() => act(p, { action: 'open_access' }, `¿Abrir el acceso de ${p.firstName}?`)}>Abrir acceso</button>}

                      <ol className="grid sm:grid-cols-2 gap-x-6">
                        {p.installments.map((i) => (
                          <li key={i.id} className="py-1.5 flex justify-between gap-3 tabular-nums text-white/75">
                            <span>{installmentName(i.position, p.installments).replace(/ de \d+$/, '')}, {short(i.dueDate)}</span>
                            <span className={cn(i.status === 'paid' ? 'text-emerald-300' : i.status === 'pending' && i.dueDate < data.today ? 'text-amber-300' : undefined)}>{formatEur(i.amountCents)} · {i.status === 'paid' ? 'pagado' : i.status === 'claimed' ? 'en revisión' : i.status === 'cancelled' ? 'cancelado' : i.dueDate < data.today ? 'sin pagar' : 'pendiente'}</span>
                          </li>
                        ))}
                      </ol>
                      {p.log && <details><summary className="cursor-pointer text-white/60 min-h-11 flex items-center">Historial</summary><p className="text-xs text-white/60 whitespace-pre-line">{p.log}</p></details>}
                    </div>
                    </Modal>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {creating && data && <NewPlan from={creating === 'new' ? null : creating} today={data.today} token={token} onClose={() => setCreating(null)} onDone={(m) => { setCreating(null); setNotice(m); load(); }} />}
      {extending && data && <Extend i={extending.i} today={data.today} onClose={() => setExtending(null)} onSave={(until) => { const x = extending; setExtending(null); act(x.plan, { action: 'extend', installmentId: x.i.id, until }); }} />}
    </Page>
  );
}
