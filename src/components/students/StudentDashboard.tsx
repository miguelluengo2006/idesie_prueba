'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Clock, Eye, Loader2, PenLine, Send } from 'lucide-react';
import {
  DOC_STATUS_LABEL,
  STUDENT_FORM_PATH,
  STUDENT_PAY_PATH,
  applicationSteps,
  canEditDocs,
  canSubmit,
  currentDocFor,
  docsProgress,
  type ApplicationStatus,
  type DocRequirement,
  type StudentDocument,
} from '@/lib/students';

import { CallCard, CampusCard, type CallInfo } from './StudentExtras';
import { FilePicker, StatusPill, dateLabel, post, useUpload } from './StudentUpload';

export interface DashboardProps {
  name: string;
  status: ApplicationStatus;
  program: string;
  cohort: { id: string; name: string; starts_at: string } | null;
  cohorts: { id: string; name: string; starts_at: string }[];
  requirements: DocRequirement[];
  docs: StudentDocument[];
  submittedAt: string | null;
  decidedAt: string | null;
  /** El equipo ha decidido no pedirle documentos */
  noDocs: boolean;
  access: 'not_started' | 'open' | 'closed' | null;
  /** Cómo va de pagos: solo para llevarle a su apartado */
  payment: 'pending' | 'done' | 'none';
  /** Lo que toca pagar ya: se destaca */
  mustPay: boolean;
  call: CallInfo | null;
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** «Mi candidatura»: en qué punto está, qué tiene que hacer y sus documentos. Los pagos van en su propio apartado. */
export default function StudentDashboard(p: DashboardProps) {
  const router = useRouter();
  const { busyId, progress, errors, setErrors, upload } = useUpload();
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const prog = docsProgress(p.requirements, p.docs);
  const editable = canEditDocs(p.status);
  const ready = canSubmit(p.status, prog, p.noDocs);

  const steps = applicationSteps(p.status, prog, p.noDocs);
  const when = [p.submittedAt, null, p.decidedAt];
  const headline: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'Tu espacio está listo' : ready ? prog.required ? 'Ya tienes lo obligatorio' : 'Tu espacio está listo' : prog.required ? `Te ${prog.missing.length === 1 ? 'falta' : 'faltan'} ${prog.missing.length} de ${prog.required} documentos` : 'Estamos preparando la lista de documentos',
    needs_changes: 'Hay documentos que tienes que cambiar',
    submitted: 'Estamos revisando tu solicitud',
    accepted: p.access === 'open' || p.payment === 'done' ? 'Tu plaza está confirmada' : 'Tu solicitud está aceptada',
    rejected: 'Tu solicitud está cerrada',
    withdrawn: 'Has retirado tu solicitud',
  };
  const sub: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'No necesitamos ningún documento tuyo. Envía la solicitud para que la revisemos.' : ready ? 'Ya puedes enviar la solicitud para que la revisemos. Si tienes algún documento opcional, súbelo antes.' : 'Cuando los tengas, envía la solicitud a revisión.',
    needs_changes: 'Mira las notas en rojo, sube el documento corregido y vuelve a enviarla.',
    submitted: 'Te escribimos en cuanto la revisemos. Si hace falta cambiar algo, lo verás aquí.',
    accepted: p.access === 'open' ? 'Ya tienes acceso al curso.' : p.payment === 'pending' ? 'Para reservar tu plaza queda el pago. Lo tienes en el apartado Pagos.' : 'Admisiones te indicará los siguientes pasos.',
    rejected: 'Si tienes dudas, escríbenos y te lo explicamos.',
    withdrawn: 'Si quieres retomarla, escríbenos.',
  };

  // Una sola cosa que hacer ahora: lo que le toca al alumno, no al equipo
  const todo =
    p.status === 'draft' || p.status === 'needs_changes'
      ? ready ? { label: 'Enviar mi solicitud', href: '#enviar' } : prog.required ? { label: prog.missing.length === 1 ? 'Completar el documento que falta' : 'Completar mi documentación', href: '#docs' } : null
      : p.status === 'accepted' && p.mustPay ? { label: 'Ir a mi pago pendiente', href: STUDENT_PAY_PATH } : null;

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
            <Link href={todo.href} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] !px-7 mt-5">
              {todo.label}
            </Link>
          )}
        </div>
        {steps.length > 0 && (
          <ol className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5 sm:p-6 grid gap-5 sm:grid-cols-3 sm:gap-6" aria-label="Estado de tu candidatura">
            {steps.map((x, i) => (
              <li key={x.label} aria-current={x.state === 'now' ? 'step' : undefined} className="flex sm:flex-col gap-3">
                <span aria-hidden="true" className={`w-9 h-9 shrink-0 rounded-full grid place-items-center text-sm font-bold ${x.state === 'done' ? 'bg-[#0063e6] text-[#fff]' : x.state === 'now' ? 'ring-2 ring-[#0063e6] text-[#0063e6]' : 'bg-[#0a1f44]/[0.06] text-[#0d1522]/60'}`}>
                  {x.state === 'done' ? <Check className="w-4 h-4" /> : i + 1}
                </span>
                <span>
                  <span className="block font-semibold text-[#0a1f44]">{x.label}</span>
                  <span className={`block text-sm mt-0.5 ${x.state === 'now' ? 'text-[#0052cc] font-semibold' : 'text-[#0d1522]/65'}`}>{x.text}{x.state === 'done' && when[i] ? ` el ${dateLabel(when[i]!)}` : ''}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        {notice && (
          <p role="status" className="rounded-xl bg-[#e6f4ea] text-[#1e6b34] px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        )}
      </section>

      {p.call && <CallCard call={p.call} />}
      {p.access && p.access !== 'not_started' && <CampusCard access={p.access} />}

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
                      {!r.required && <span className="text-xs text-[#0d1522]/65">Opcional, no hace falta para enviarla</span>}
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
                  {editable && d?.status !== 'approved' && r.kind === 'form' && (
                    <Link href={STUDENT_FORM_PATH} className={`inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-4 text-sm font-semibold transition-colors ${d && d.status !== 'rejected' ? 'bg-[#fff] text-[#0a1f44] ring-1 ring-[#0a1f44]/15 hover:ring-[#0063e6]/50' : 'bg-[#0063e6] text-[#fff] hover:bg-[#0052cc]'}`}>
                      <PenLine className="w-4 h-4" aria-hidden="true" /> {d ? 'Cambiar' : 'Rellenar'}
                    </Link>
                  )}
                  {editable && d?.status !== 'approved' && r.kind !== 'form' && (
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

    </div>
  );
}
