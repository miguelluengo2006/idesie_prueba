'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowUpRight, Check, Clock, Eye, FileUp, Loader2, RefreshCw, Send } from 'lucide-react';
import {
  DOC_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  STATUS_STUDENT_LABEL,
  canEditDocs,
  canSubmit,
  currentDocFor,
  docsProgress,
  formatEurCents,
  paymentsSummary,
  type ApplicationStatus,
  type DocRequirement,
  type StudentDocument,
  type StudentPayment,
} from '@/lib/students';

import { CallCard, CampusCard, PlanCard, type CallInfo, type PlanInfo } from './StudentExtras';

export interface DashboardProps {
  name: string;
  status: ApplicationStatus;
  program: string;
  cohort: { id: string; name: string; starts_at: string } | null;
  cohorts: { id: string; name: string; starts_at: string }[];
  requirements: DocRequirement[];
  docs: StudentDocument[];
  payments: StudentPayment[];
  transferDetails: string;
  today: string;
  online: boolean;
  /** El equipo ha decidido no pedirle documentos */
  noDocs: boolean;
  plan: PlanInfo | null;
  call: CallInfo | null;
}

const dateLabel = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Sube el archivo directamente al almacenamiento privado con un permiso de un solo uso. Informa del progreso. */
async function uploadFile(file: File, kind: 'doc' | 'receipt', onProgress: (pct: number) => void): Promise<string> {
  const res = await fetch('/api/students/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, name: file.name, type: file.type, size: file.size }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'No se pudo preparar la subida.');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', json.url);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('x-upsert', 'false');
    // La pasarela de Supabase pide la clave pública; el permiso real va en el token firmado de la URL
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (anon) {
      xhr.setRequestHeader('apikey', anon);
      xhr.setRequestHeader('Authorization', `Bearer ${anon}`);
    }
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('La subida ha fallado. Inténtalo de nuevo.')));
    xhr.onerror = () => reject(new Error('Se ha cortado la conexión. Inténtalo de nuevo.'));
    xhr.send(file);
  });
  return json.path as string;
}

function StatusPill({ tone, children }: { tone: 'ok' | 'warn' | 'wait' | 'muted'; children: React.ReactNode }) {
  const cls = {
    ok: 'bg-[#e6f4ea] text-[#1e6b34]',
    warn: 'bg-[#fdecea] text-[#b42318]',
    wait: 'bg-[#e8f0ff] text-[#0052cc]',
    muted: 'bg-[#0a1f44]/[0.06] text-[#0d1522]/65',
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

function FilePicker({ label, busy, progress, onFile, variant = 'primary' }: { label: string; busy: boolean; progress: number; onFile: (f: File) => void; variant?: 'primary' | 'ghost' }) {
  const ref = useRef<HTMLInputElement>(null);
  const cls =
    variant === 'primary'
      ? 'bg-[#0063e6] text-[#fff] hover:bg-[#0052cc]'
      : 'bg-[#fff] text-[#0a1f44] ring-1 ring-[#0a1f44]/15 hover:ring-[#0063e6]/50';
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        className={`inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-4 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-80 disabled:cursor-wait ${cls}`}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : variant === 'primary' ? <FileUp className="w-4 h-4" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        {busy ? `Subiendo ${progress}%` : label}
      </button>
    </>
  );
}

export default function StudentDashboard(p: DashboardProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const prog = docsProgress(p.requirements, p.docs);
  const pay = paymentsSummary(p.payments, p.today);
  const editable = canEditDocs(p.status);
  const ready = canSubmit(p.status, prog, p.noDocs);
  const livePayments = p.payments.filter((x) => x.status !== 'cancelled');

  async function upload(key: string, file: File, kind: 'doc' | 'receipt', register: (path: string) => Promise<Response>) {
    setBusyId(key);
    setProgress(0);
    setErrors((e) => ({ ...e, [key]: '' }));
    try {
      const path = await uploadFile(file, kind, setProgress);
      const res = await register(path);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No se pudo guardar.');
      router.refresh();
    } catch (err) {
      setErrors((e) => ({ ...e, [key]: err instanceof Error ? err.message : 'No se pudo subir.' }));
    } finally {
      setBusyId(null);
    }
  }

  const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // Qué paso está activo: documentación → revisión → pagos
  const step = p.status === 'accepted' || livePayments.length || p.plan ? 3 : p.status === 'submitted' ? 2 : 1;
  const headline: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'Tu espacio está listo' : prog.required ? ready ? 'Ya tienes todos los documentos' : `Te ${prog.missing.length === 1 ? 'falta' : 'faltan'} ${prog.missing.length} de ${prog.required} documentos` : 'Estamos preparando la lista de documentos',
    needs_changes: 'Hay documentos que tienes que cambiar',
    submitted: 'Estamos revisando tu solicitud',
    accepted: p.plan?.access === 'open' || (pay.totalCents && pay.paidCents >= pay.totalCents) ? 'Tu plaza está confirmada' : 'Tu solicitud está aceptada',
    rejected: 'Tu solicitud está cerrada',
    withdrawn: 'Has retirado tu solicitud',
  };
  const sub: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'No necesitamos ningún documento tuyo. Envía la solicitud para que la revisemos.' : ready ? 'Solo queda enviar la solicitud para que la revisemos.' : 'Cuando los subas todos, envía la solicitud a revisión.',
    needs_changes: 'Mira las notas en rojo, sube el documento corregido y vuelve a enviarla.',
    submitted: 'Te escribimos en cuanto la revisemos. Si hace falta cambiar algo, lo verás aquí.',
    accepted: p.plan?.access === 'open' ? 'Ya tienes acceso al curso. Aquí ves tus pagos cuando te toquen.' : pay.next || p.plan?.next ? 'Abajo tienes los pagos para reservar tu plaza.' : 'Admisiones te indicará los siguientes pasos.',
    rejected: 'Si tienes dudas, escríbenos y te lo explicamos.',
    withdrawn: 'Si quieres retomarla, escríbenos.',
  };

  // Una sola cosa que hacer ahora: lo que le toca al alumno, no al equipo
  // Con el curso ya abierto, la cuota siguiente no es urgente: solo se destaca si se ha pasado la fecha
  const mustPay = p.plan?.next ? p.plan.next.state === 'late' || (p.plan.next.state === 'next' && p.plan.access !== 'open') : pay.next?.status === 'pending';
  const todo =
    p.status === 'draft' || p.status === 'needs_changes'
      ? ready ? { label: 'Enviar mi solicitud', href: '#enviar' } : prog.required ? { label: prog.missing.length === 1 ? 'Subir el documento que falta' : 'Subir mis documentos', href: '#docs' } : null
      : p.status === 'accepted' && mustPay ? { label: 'Ver mi pago pendiente', href: '#pagos' } : null;

  return (
    <div className="grid gap-10">
      {/* Estado */}
      <section aria-labelledby="estado" className="grid gap-6">
        <div>
          <p className="text-xs font-semibold tracking-[0.22em] uppercase text-[#0063e6]">
            {p.program}
            {p.cohort ? ` · empieza el ${dateLabel(p.cohort.starts_at)}` : ''}
          </p>
          <h1 id="estado" className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44] mt-3 text-balance">
            {headline[p.status]}
          </h1>
          <p className="text-[#0d1522]/70 mt-2 max-w-2xl">{sub[p.status]}</p>
          {todo && (
            <a href={todo.href} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] !px-7 mt-5">
              {todo.label}
            </a>
          )}
        </div>
        <ol className="grid grid-cols-3 gap-2" aria-label="Pasos de la admisión">
          {['Documentación', 'Revisión', 'Pagos'].map((label, i) => {
            const n = i + 1;
            const done = n < step;
            const active = n === step;
            return (
              <li key={label} aria-current={active ? 'step' : undefined} className="grid gap-2">
                <span className={`h-1.5 rounded-full ${done || active ? 'bg-[#0063e6]' : 'bg-[#0a1f44]/12'} ${active && !done ? 'opacity-100' : ''}`} />
                <span className={`text-xs sm:text-sm font-semibold ${active ? 'text-[#0a1f44]' : done ? 'text-[#0063e6]' : 'text-[#0d1522]/65'}`}>
                  {done ? '✓ ' : ''}
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
        {notice && (
          <p role="status" className="rounded-xl bg-[#e6f4ea] text-[#1e6b34] px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        )}
      </section>

      {p.call && <CallCard call={p.call} />}
      {p.plan && p.plan.access !== 'not_started' && <CampusCard access={p.plan.access} />}

      {/* Documentación */}
      <section aria-labelledby="docs" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="docs" className="scroll-mt-6 font-kinetic font-bold text-xl text-[#0a1f44]">
            Documentación
          </h2>
          {prog.required > 0 && (
            <span className="text-sm text-[#0d1522]/65 tabular-nums">
              {prog.uploaded} de {prog.required} obligatorios subidos
            </span>
          )}
        </div>

        {p.noDocs ? (
          <p className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-6 text-[#0d1522]/70">No tienes que subir nada.</p>
        ) : p.requirements.length === 0 ? (
          <p className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-6 text-[#0d1522]/70">El equipo de admisiones está preparando la lista de documentos. Te avisaremos por email.</p>
        ) : (
          <ul className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 divide-y divide-[#0a1f44]/[0.07] overflow-hidden">
            {p.requirements.map((r) => {
              const d = currentDocFor(r.id, p.docs);
              const key = `doc-${r.id}`;
              return (
                <li key={r.id} className="p-4 sm:p-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[#0a1f44]">{r.label}</p>
                      {!r.required && <span className="text-xs text-[#0d1522]/65">Opcional</span>}
                      {d ? (
                        <StatusPill tone={d.status === 'approved' ? 'ok' : d.status === 'rejected' ? 'warn' : 'wait'}>
                          {d.status === 'approved' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : d.status === 'rejected' ? <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" /> : <Clock className="w-3.5 h-3.5" aria-hidden="true" />}
                          {DOC_STATUS_LABEL[d.status]}
                        </StatusPill>
                      ) : (
                        r.required && <StatusPill tone="muted">Falta</StatusPill>
                      )}
                    </div>
                    {r.help && <p className="text-sm text-[#0d1522]/65 mt-1">{r.help}</p>}
                    {d && (
                      <a href={`/api/students/files/${d.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 text-sm text-[#0052cc] hover:underline max-w-full">
                        <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{d.file_name}</span>
                        <span className="text-[#0d1522]/65 shrink-0">· {kb(d.size_bytes)}</span>
                      </a>
                    )}
                    {d?.status === 'rejected' && d.review_note && <p className="mt-2 text-sm text-[#b42318]">Admisiones: {d.review_note}</p>}
                    {errors[key] && (
                      <p role="alert" className="mt-2 text-sm text-[#b42318]">
                        {errors[key]}
                      </p>
                    )}
                  </div>
                  {editable && d?.status !== 'approved' && (
                    <FilePicker
                      label={d ? 'Cambiar' : 'Subir'}
                      variant={d && d.status !== 'rejected' ? 'ghost' : 'primary'}
                      busy={busyId === key}
                      progress={progress}
                      onFile={(f) => upload(key, f, 'doc', (path) => post('/api/students/documents', { requirementId: r.id, path, fileName: f.name }))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!p.noDocs && <p className="text-xs text-[#0d1522]/65">PDF o foto (JPG, PNG, HEIC), hasta 15 MB. Solo el equipo de admisiones puede ver tus documentos.</p>}

        {(p.status === 'draft' || p.status === 'needs_changes') && (p.requirements.length > 0 || p.noDocs) && (
          <div id="enviar" className="scroll-mt-6 rounded-2xl bg-[#0a1f44] text-[#fff] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{ready ? 'Todo listo para enviar' : 'Envía la solicitud cuando esté completa'}</p>
              <p className="text-sm text-[#c9d9f0] mt-1">
                {ready ? 'Admisiones revisará tus documentos y te escribirá.' : `Te falta: ${prog.missing.map((m) => m.label).join(', ')}.`}
              </p>
              {errors.submit && (
                <p role="alert" className="text-sm text-[#ffb4a8] mt-2">
                  {errors.submit}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={!ready || submitting}
              onClick={async () => {
                setSubmitting(true);
                setErrors((e) => ({ ...e, submit: '' }));
                const res = await post('/api/students/submit', {}).catch(() => null);
                const json = await res?.json().catch(() => ({}));
                setSubmitting(false);
                if (!res?.ok) return setErrors((e) => ({ ...e, submit: json?.error || 'No se pudo enviar.' }));
                setNotice('Solicitud enviada. Te escribimos en cuanto la revisemos.');
                router.refresh();
              }}
              className="btn btn-cta justify-center min-h-[52px] shrink-0 disabled:!bg-[#fff]/10 disabled:!text-[#fff]/55 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
              Enviar a revisión
            </button>
          </div>
        )}
      </section>

      {/* Convocatoria (solo mientras la completa) */}
      {(p.status === 'draft' || p.status === 'needs_changes') && p.cohorts.length > 1 && (
        <section aria-labelledby="conv" className="grid gap-3">
          <h2 id="conv" className="font-kinetic font-bold text-xl text-[#0a1f44]">
            Convocatoria
          </h2>
          <label className="flex flex-col gap-2 text-sm text-[#0d1522]/70 max-w-sm">
            ¿Cuándo quieres empezar?
            <select
              defaultValue={p.cohort?.id || ''}
              onChange={async (e) => {
                const res = await fetch('/api/students/application', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cohortId: e.target.value }) });
                if (res.ok) router.refresh();
                else setErrors((x) => ({ ...x, cohort: 'No se pudo cambiar la convocatoria.' }));
              }}
              className="h-12 rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] cursor-pointer focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25"
            >
              {p.cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  Empieza el {dateLabel(c.starts_at)}
                </option>
              ))}
            </select>
          </label>
          {errors.cohort && <p className="text-sm text-[#b42318]">{errors.cohort}</p>}
        </section>
      )}

      {/* Pagos */}
      <section aria-labelledby="pagos" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="pagos" className="scroll-mt-6 font-kinetic font-bold text-xl text-[#0a1f44]">
            Pagos
          </h2>
          {pay.totalCents > 0 && (
            <span className="text-sm text-[#0d1522]/65 tabular-nums">
              Pagado {formatEurCents(pay.paidCents)} de {formatEurCents(pay.totalCents)}
            </span>
          )}
        </div>
        {p.plan && <PlanCard plan={p.plan} />}
        {p.plan && livePayments.length === 0 ? null : livePayments.length === 0 ? (
          <p className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-6 text-[#0d1522]/70">Cuando admisiones acepte tu solicitud, verás aquí {p.online ? 'tus cuotas y el botón para pagarlas' : 'los pagos para reservar tu plaza'}.</p>
        ) : (
          <>
            <ul className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 divide-y divide-[#0a1f44]/[0.07] overflow-hidden">
              {livePayments.map((x) => {
                const key = `pay-${x.id}`;
                const overdue = x.status === 'pending' && x.due_date && x.due_date < p.today;
                return (
                  <li key={x.id} className="p-4 sm:p-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#0a1f44]">{x.concept}</p>
                        <StatusPill tone={x.status === 'paid' ? 'ok' : overdue ? 'warn' : x.status === 'receipt_uploaded' ? 'wait' : 'muted'}>
                          {x.status === 'paid' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          {overdue ? 'Vencido' : PAYMENT_STATUS_LABEL[x.status]}
                        </StatusPill>
                      </div>
                      <p className="text-sm text-[#0d1522]/65 mt-1 tabular-nums">
                        <span className="font-kinetic font-bold text-lg text-[#0a1f44] mr-2">{formatEurCents(x.amount_cents)}</span>
                        {x.status === 'paid' && x.paid_at ? `Pagado el ${dateLabel(x.paid_at)}` : x.due_date ? `Antes del ${dateLabel(x.due_date)}` : ''}
                      </p>
                      <p className="text-xs text-[#0d1522]/65 mt-1">
                        Referencia: <span className="font-mono">{x.reference}</span>
                      </p>
                      {x.status === 'receipt_uploaded' && <p className="text-sm text-[#0d1522]/70 mt-2">Hemos recibido tu justificante. Lo confirmamos en cuanto llegue la transferencia.</p>}
                      {errors[key] && (
                        <p role="alert" className="mt-2 text-sm text-[#b42318]">
                          {errors[key]}
                        </p>
                      )}
                    </div>
                    {(x.status === 'pending' || x.status === 'receipt_uploaded') && (
                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        {x.status === 'pending' && (
                          <a href={`/api/students/payments/${x.id}/flywire`} className="inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-4 text-sm font-semibold bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] transition-colors">
                            Pagar con Flywire <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                          </a>
                        )}
                        <FilePicker
                          label={x.status === 'receipt_uploaded' ? 'Cambiar justificante' : 'Subir justificante'}
                          variant="ghost"
                          busy={busyId === key}
                          progress={progress}
                          onFile={(f) => upload(key, f, 'receipt', (path) => post(`/api/students/payments/${x.id}/receipt`, { path, fileName: f.name }))}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5">
                <p className="font-semibold text-[#0a1f44]">Con Flywire</p>
                <p className="text-sm text-[#0d1522]/70 mt-1">Tarjeta o transferencia desde tu país y en tu moneda. El pago se marca solo cuando Flywire nos lo confirma.</p>
              </div>
              <div className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5">
                <p className="font-semibold text-[#0a1f44]">Por transferencia bancaria</p>
                {p.transferDetails ? (
                  <p className="text-sm text-[#0d1522]/80 mt-1 whitespace-pre-line">{p.transferDetails}</p>
                ) : (
                  <p className="text-sm text-[#0d1522]/70 mt-1">Pide los datos bancarios a admisiones.</p>
                )}
                <p className="text-sm text-[#0d1522]/70 mt-2">Pon la referencia del pago en el concepto y sube aquí el justificante.</p>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
