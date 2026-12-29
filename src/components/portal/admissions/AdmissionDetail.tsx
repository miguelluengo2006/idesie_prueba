'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, Loader2, Mail, Phone, Plus, X } from 'lucide-react';
import Modal from '@/components/portal/Modal';
import { crm } from '@/components/portal/crmApi';
import { MoreMenu, Skeleton } from '@/components/portal/ui';
import {
  DOC_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  STATUS_TEAM_LABEL,
  currentDocFor,
  docsProgress,
  formatEurCents,
  paymentsSummary,
  type ApplicationStatus,
  type DocRequirement,
  type StudentDocument,
  type StudentPayment, PROGRAMS, modalityOf, programIdOf } from '@/lib/students';
import { cn } from '@/lib/utils';
import DocPicker, { type DocChoice } from './DocPicker';
import { areaCls, inputCls, lblCls, primaryBtn } from './shared';

type Detail = {
  app: { id: string; status: ApplicationStatus; source: string; cohort_id: string | null; lead_id: string | null; team_notes: string; program: string; country: string; created_at: string; submitted_at: string | null };
  student: { name: string; email: string; phone: string; last_login_at: string | null };
  cohort: { id: string; name: string; starts_at: string } | null;
  docs: StudentDocument[];
  payments: StudentPayment[];
  requirements: DocRequirement[];
  catalog: DocRequirement[];
  docUrls: Record<string, string | null>;
  receiptUrls: Record<string, string | null>;
};

const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

const DOC_TONE: Record<string, string> = { approved: 'text-[#4cc38a]', rejected: 'text-[#dc4b34]', pending: 'text-[var(--signal)]', replaced: 'text-white/40' };

/** Ficha de una solicitud: documentos para validar, decisión, pagos y notas internas. */
export default function AdmissionDetail({ id, token, cohorts, onClose, onChanged }: { id: string; token?: string; cohorts: { id: string; name: string }[]; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<null | 'needs_changes' | 'accepted' | 'rejected'>(null);
  const [message, setMessage] = useState('');
  const [payForm, setPayForm] = useState(false);
  const [pay, setPay] = useState({ concept: 'Reserva de plaza', amount: '', dueDate: '' });
  const [notes, setNotes] = useState('');
  const [picking, setPicking] = useState<DocChoice[] | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await crm<Detail>(token, `/api/admissions/${id}`);
      setD(data);
      setNotes(data.app.team_notes || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar');
    }
  }, [id, token]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError('');
    try {
      await fn();
      await load();
      onChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
      return false;
    } finally {
      setBusy(null);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const prog = d ? docsProgress(d.requirements.filter((r) => r.active !== false), d.docs) : null;
  const sum = d ? paymentsSummary(d.payments, today) : null;
  const extraDocs = d ? d.docs.filter((x) => x.status !== 'replaced' && !d.requirements.some((r) => r.id === x.requirement_id && r.active !== false)) : [];

  return (
    <Modal title={d ? d.student.name || d.student.email : 'Solicitud'} onClose={onClose} wide>
      {!d ? (
        error ? <p role="alert" className="text-sm text-[#dc4b34]">{error}</p> : <div className="grid gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
      ) : (
        <div className="grid gap-7">
          {/* Cabecera */}
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="pn-state">{STATUS_TEAM_LABEL[d.app.status]}</span>
              <span className="text-white/50">{d.app.source === 'invite' ? 'Invitado por el equipo' : 'Pidió plaza en la web'} · {day(d.app.created_at)}</span>
              {d.app.lead_id && (
                <Link href={`/portal/leads?vista=todos&open=${d.app.lead_id}`} className="inline-flex items-center gap-1 text-[var(--signal)] hover:underline">
                  Ver lead <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/70">
              <a href={`mailto:${d.student.email}`} className="inline-flex items-center gap-1.5 hover:text-white"><Mail className="w-4 h-4" aria-hidden="true" />{d.student.email}</a>
              {d.student.phone && <a href={`tel:${d.student.phone}`} className="inline-flex items-center gap-1.5 hover:text-white"><Phone className="w-4 h-4" aria-hidden="true" />{d.student.phone}</a>}
              {d.app.country && <span>{d.app.country}</span>}
              <span className="text-white/45">{d.student.last_login_at ? `Último acceso ${day(d.student.last_login_at)}` : 'Aún no ha entrado'}</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
              <div>
                <label className={lblCls} htmlFor="adm-mod">Máster</label>
                <select id="adm-mod" className={inputCls} value={programIdOf(d.app.program)} onChange={(e) => act('program', () => crm(token, `/api/admissions/${id}`, { method: 'PATCH', body: { program: e.target.value } }))}>
                  {Object.entries(PROGRAMS).map(([k, x]) => <option key={k} value={k}>{x.short}</option>)}
                </select>
              </div>
            {programIdOf(d.app.program) === 'mbim' && <div>
              <label className={lblCls} htmlFor="adm-cohort">Convocatoria</label>
              <select id="adm-cohort" className={inputCls} value={d.app.cohort_id || ''} onChange={(e) => act('cohort', () => crm(token, `/api/admissions/${id}`, { method: 'PATCH', body: { cohortId: e.target.value || null } }))}>
                <option value="">Sin convocatoria</option>
                {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>}
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-[#dc4b34]">{error}</p>}

          {/* Documentos */}
          <section className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="pn-title">Documentos</h3>
              {prog && prog.required > 0 && <span className="text-xs text-white/50 tabular-nums">{prog.approved} validados · {prog.uploaded} de {prog.required} subidos</span>}
            </div>
            {picking ? (
              <div className="rounded-2xl border border-[var(--portal-line)] p-4 grid gap-3">
                <p className="text-sm text-white/60">Marca qué le pides y si es obligatorio para enviar la solicitud. Lo ve en su espacio al momento. Lo que ya haya subido se conserva.</p>
                <DocPicker catalog={d.catalog} value={picking} onChange={setPicking} />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setPicking(null)} className="pn-btn-ghost">Cancelar</button>
                  <button type="button" disabled={!!busy} onClick={async () => { if (await act('docs', () => crm(token, `/api/admissions/${id}/requirements`, { method: 'PUT', body: { docs: picking } }))) setPicking(null); }} className={primaryBtn}>Guardar</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setPicking(d.requirements)} className="pn-btn-ghost justify-self-start">Elegir qué se le pide y qué es obligatorio</button>
            )}
            {d.requirements.length === 0 && !picking && <p className="text-sm text-white/50">Ahora no se le pide ningún documento.</p>}
            <ul className="grid gap-3 md:grid-cols-2 items-start">
              {[...d.requirements.filter((r) => r.active !== false).map((r) => ({ r, doc: currentDocFor(r.id, d.docs) })), ...extraDocs.map((doc) => ({ r: null, doc }))].map(({ r, doc }) => (
                <li key={r?.id || doc!.id} className="rounded-2xl border border-[var(--portal-line)] p-3 grid gap-3">
                  {doc && d.docUrls[doc.id] && /^image\/(jpe?g|png|webp)$/.test(doc.mime || '') && (
                    <a href={d.docUrls[doc.id]!} target="_blank" rel="noreferrer" className="block h-32 rounded-xl overflow-hidden bg-[var(--portal-surface-3)]" aria-label={`Abrir ${doc.file_name}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={d.docUrls[doc.id]!} alt="" className="w-full h-full object-cover" />
                    </a>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{r?.label || doc?.label}{r && !r.required && <span className="text-white/40 font-normal"> · opcional</span>}</p>
                      {doc ? (
                        <p className="text-xs text-white/50 mt-0.5">
                          <span className={DOC_TONE[doc.status]}>{DOC_STATUS_LABEL[doc.status]}</span> · {day(doc.created_at)} ·{' '}
                          {d.docUrls[doc.id] ? <a href={d.docUrls[doc.id]!} target="_blank" rel="noreferrer" className="text-[var(--signal)] hover:underline">{doc.file_name}</a> : doc.file_name}
                        </p>
                      ) : (
                        <p className="text-xs text-white/40 mt-0.5">{r?.kind === 'form' ? 'La rellena y la firma en su espacio' : r?.required ? 'Falta' : 'No subido'}</p>
                      )}
                      {doc?.status === 'rejected' && doc.review_note && <p className="text-xs text-[#dc4b34] mt-1">Nota al alumno: {doc.review_note}</p>}
                    </div>
                    {doc && doc.status !== 'replaced' && rejecting !== doc.id && (
                      <div className="flex gap-1.5">
                        {doc.status !== 'approved' && (
                          <button type="button" disabled={!!busy} onClick={() => act(`ok-${doc.id}`, () => crm(token, `/api/admissions/${id}/documents/${doc.id}`, { method: 'POST', body: { action: 'approve' } }))} className="pn-btn-ghost !min-h-9 !px-3 text-xs">
                            {busy === `ok-${doc.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" aria-hidden="true" />} Validar
                          </button>
                        )}
                        {doc.status !== 'rejected' && (
                          <button type="button" disabled={!!busy} onClick={() => { setRejecting(doc.id); setNote(''); }} className="pn-btn-ghost !min-h-9 !px-3 text-xs">
                            <X className="w-3.5 h-3.5" aria-hidden="true" /> Pedir cambio
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {doc && rejecting === doc.id && (
                    <form
                      className="grid gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (await act(`no-${doc.id}`, () => crm(token, `/api/admissions/${id}/documents/${doc.id}`, { method: 'POST', body: { action: 'reject', note } }))) setRejecting(null);
                      }}
                    >
                      <input autoFocus aria-label="Qué tiene que cambiar" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué tiene que cambiar (lo verá el alumno): está caducado, falta la otra cara…" required minLength={3} maxLength={600} />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setRejecting(null)} className="pn-btn-ghost !min-h-9 text-xs">Cancelar</button>
                        <button type="submit" disabled={!!busy} className={cn(primaryBtn, '!min-h-9 text-xs')}>Guardar nota</button>
                      </div>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* Decisión */}
          {d.app.status !== 'withdrawn' && (
            <section className="grid gap-3">
              <h3 className="pn-title">Decisión</h3>
              {!decision ? (
                <div className="flex flex-wrap gap-2">
                  {d.app.status !== 'needs_changes' && <button type="button" onClick={() => { setDecision('needs_changes'); setMessage(''); }} className="pn-btn-ghost">Pedir cambios</button>}
                  {d.app.status !== 'accepted' && <button type="button" onClick={() => { setDecision('accepted'); setMessage(''); }} className={primaryBtn}>Admitir</button>}
                  {d.app.status !== 'rejected' && <button type="button" onClick={() => { setDecision('rejected'); setMessage(''); }} className="pn-btn-ghost text-[#dc4b34]">No admitir</button>}
                </div>
              ) : (
                <form
                  className="grid gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await act('decision', () => crm(token, `/api/admissions/${id}`, { method: 'PATCH', body: { status: decision, message } }))) setDecision(null);
                  }}
                >
                  <label className={lblCls} htmlFor="adm-msg">
                    {decision === 'accepted' ? 'Mensaje para el alumno (opcional): se envía con el aviso de admisión' : decision === 'rejected' ? 'Mensaje para el alumno (opcional)' : 'Qué tiene que revisar (se le envía por email)'}
                  </label>
                  <textarea id="adm-msg" rows={3} className={areaCls} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1200} required={decision === 'needs_changes'} />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setDecision(null)} className="pn-btn-ghost">Cancelar</button>
                    <button type="submit" disabled={!!busy} className={primaryBtn}>
                      {busy === 'decision' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      {decision === 'accepted' ? 'Admitir y avisar' : decision === 'rejected' ? 'Cerrar y avisar' : 'Pedir cambios y avisar'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Pagos */}
          <section className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="pn-title">Pagos</h3>
              {sum && sum.totalCents > 0 && <span className="text-xs text-white/50 tabular-nums">Cobrado {formatEurCents(sum.paidCents)} de {formatEurCents(sum.totalCents)}</span>}
            </div>
            {d.payments.length === 0 && !payForm && <p className="text-sm text-white/50">{modalityOf(d.app.program) === 'online' ? <>Las cuotas del online se crean en <a href="/portal/cuotas" className="underline underline-offset-4">Cuotas</a> con este mismo email, y le aparecen en su espacio.</> : 'Sin pagos. Crea la reserva de plaza cuando le admitas.'}</p>}
            <ul className="grid gap-3 md:grid-cols-2 items-start">
              {d.payments.map((p) => (
                <li key={p.id} className={cn('rounded-2xl border border-[var(--portal-line)] p-3 flex flex-wrap items-center justify-between gap-3', p.status === 'cancelled' && 'opacity-50')}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.concept} · <span className="tabular-nums">{formatEurCents(p.amount_cents)}</span></p>
                    <p className="text-xs text-white/50 mt-0.5">
                      {PAYMENT_STATUS_LABEL[p.status]}
                      {p.status === 'paid' && p.paid_at ? ` el ${day(p.paid_at)}${p.method === 'flywire' ? ' por Flywire' : p.method === 'transfer' ? ' por transferencia' : ''}` : p.due_date ? ` · vence ${day(p.due_date)}` : ''} · <span className="font-mono">{p.reference}</span>
                    </p>
                    {d.receiptUrls[p.id] && <a href={d.receiptUrls[p.id]!} target="_blank" rel="noreferrer" className="text-xs text-[var(--signal)] hover:underline">Ver justificante: {p.receipt_name}</a>}
                  </div>
                  {(p.status === 'pending' || p.status === 'receipt_uploaded') && (
                    <div className="flex items-center gap-1.5">
                      <button type="button" disabled={!!busy} onClick={() => window.confirm(`¿Marcar «${p.concept}» (${formatEurCents(p.amount_cents)}) como cobrado? Se avisa al alumno.`) && act(`paid-${p.id}`, () => crm(token, `/api/admissions/payments/${p.id}`, { method: 'PATCH', body: { action: 'mark_paid' } }))} className={cn(primaryBtn, '!min-h-9 text-xs')}>
                        {busy === `paid-${p.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        {p.status === 'receipt_uploaded' ? 'Confirmar cobro' : 'Marcar cobrado'}
                      </button>
                      <MoreMenu
                        items={[
                          ...(p.status === 'receipt_uploaded' ? [{ label: 'El justificante no vale', onSelect: () => act(`rr-${p.id}`, () => crm(token, `/api/admissions/payments/${p.id}`, { method: 'PATCH', body: { action: 'reject_receipt' } })) }] : []),
                          { label: 'Anular pago', danger: true, onSelect: () => window.confirm('¿Anular este pago? El alumno dejará de verlo.') && act(`cx-${p.id}`, () => crm(token, `/api/admissions/payments/${p.id}`, { method: 'PATCH', body: { action: 'cancel' } })) },
                        ]}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {payForm ? (
              <form
                className="rounded-2xl border border-[var(--portal-line-strong)] p-4 grid gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await act('pay', () => crm(token, `/api/admissions/${id}/payments`, { method: 'POST', body: pay }))) {
                    setPayForm(false);
                    setPay({ concept: 'Reserva de plaza', amount: '', dueDate: '' });
                  }
                }}
              >
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-3">
                    <label className={lblCls} htmlFor="pay-concept">Concepto</label>
                    <input id="pay-concept" className={inputCls} value={pay.concept} onChange={(e) => setPay({ ...pay, concept: e.target.value })} required minLength={2} maxLength={120} />
                  </div>
                  <div>
                    <label className={lblCls} htmlFor="pay-amount">Importe (€)</label>
                    <input id="pay-amount" inputMode="decimal" className={inputCls} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} placeholder="0,00" required />
                  </div>
                  <div>
                    <label className={lblCls} htmlFor="pay-due">Fecha límite (opcional)</label>
                    <input id="pay-due" type="date" className={inputCls} value={pay.dueDate} onChange={(e) => setPay({ ...pay, dueDate: e.target.value })} />
                  </div>
                </div>
                <p className="text-xs text-white/45">El alumno recibe un email y lo verá en su espacio con la opción de pagar con Flywire o por transferencia.</p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setPayForm(false)} className="pn-btn-ghost">Cancelar</button>
                  <button type="submit" disabled={!!busy} className={primaryBtn}>
                    {busy === 'pay' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Crear pago
                  </button>
                </div>
              </form>
            ) : (
              d.app.status !== 'rejected' && d.app.status !== 'withdrawn' && (
                <button type="button" onClick={() => setPayForm(true)} className="pn-btn-ghost justify-self-start">
                  <Plus className="w-4 h-4" aria-hidden="true" /> Añadir pago
                </button>
              )
            )}
          </section>

          {/* Notas internas */}
          <section className="grid gap-2">
            <label className="pn-title" htmlFor="adm-notes">Notas del equipo</label>
            <textarea id="adm-notes" rows={3} className={areaCls} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} placeholder="Solo las ve el equipo" />
            {notes !== (d.app.team_notes || '') && (
              <button type="button" disabled={!!busy} onClick={() => act('notes', () => crm(token, `/api/admissions/${id}`, { method: 'PATCH', body: { teamNotes: notes } }))} className={cn(primaryBtn, 'justify-self-end')}>
                Guardar notas
              </button>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}
