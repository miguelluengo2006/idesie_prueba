'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Check, Clock, Eye, FileText, Loader2, Mail, MessageCircle, PenLine, Phone, Send } from 'lucide-react';
import { CONTACT } from '@/lib/bim';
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
import AdmissionBuilding from './AdmissionBuilding';
import { FilePicker, dateLabel, post, useUpload } from './StudentUpload';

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

  // Lo más común: solo le queda rellenar y firmar la solicitud
  const onlyForm = p.status === 'draft' && prog.missing.length === 1 && prog.missing[0].kind === 'form';
  const steps = applicationSteps(p.status, prog, p.noDocs);
  const when = [p.submittedAt, null, p.decidedAt];
  const headline: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'Tu espacio está listo' : ready ? prog.required ? 'Ya tienes lo obligatorio' : 'Tu espacio está listo' : onlyForm ? 'Rellena tu solicitud de inscripción' : prog.required ? `Te ${prog.missing.length === 1 ? 'falta 1 documento' : `faltan ${prog.missing.length} documentos`}` : 'Estamos preparando la lista de documentos',
    needs_changes: prog.missing.length === 1 ? 'Hay un documento que tienes que cambiar' : 'Hay algo que tienes que cambiar',
    submitted: 'Estamos revisando tu solicitud',
    accepted: p.access === 'open' || p.payment === 'done' ? 'Tu plaza está confirmada' : 'Tu solicitud está aceptada',
    rejected: 'Tu solicitud está cerrada',
    withdrawn: 'Has retirado tu solicitud',
  };
  const sub: Record<ApplicationStatus, string> = {
    draft: p.noDocs ? 'No necesitamos ningún documento tuyo. Envía la solicitud para que la revisemos.' : ready ? 'Ya puedes enviar la solicitud para que la revisemos. Si tienes algún documento opcional, súbelo antes.' : onlyForm ? 'Es lo único obligatorio que te queda. Después la envías y la revisamos.' : 'Cuando los tengas, envía la solicitud a revisión.',
    needs_changes: 'Mira las notas en rojo, sube el documento corregido y vuelve a enviarla.',
    submitted: 'Te escribimos en cuanto la revisemos. Si hace falta cambiar algo, lo verás aquí.',
    accepted: p.access === 'open' ? 'Ya tienes acceso al curso.' : p.payment === 'pending' ? 'Para reservar tu plaza queda el pago. Lo tienes en el apartado Pagos.' : 'Admisiones te indicará los siguientes pasos.',
    rejected: 'Si tienes dudas, escríbenos y te lo explicamos.',
    withdrawn: 'Si quieres retomarla, escríbenos.',
  };

  // Una sola cosa que hacer ahora: lo que le toca al alumno, no al equipo
  const todo =
    p.status === 'draft' || p.status === 'needs_changes'
      ? ready ? { label: 'Enviar mi solicitud', href: '#enviar' } : onlyForm ? { label: 'Rellenar mi solicitud', href: STUDENT_FORM_PATH } : p.status === 'needs_changes' ? { label: 'Ver qué tengo que cambiar', href: '#docs' } : prog.required ? { label: prog.missing.length === 1 ? 'Completar el documento que falta' : 'Completar mi documentación', href: '#docs' } : null
      : p.status === 'accepted' && p.mustPay ? { label: 'Ir a mi pago pendiente', href: STUDENT_PAY_PATH } : null;

  const docRow = (r: DocRequirement) => {
    const d = currentDocFor(r.id, p.docs);
    const key = `doc-${r.id}`;
    const bad = d?.status === 'rejected';
    const Icon = !d ? (r.kind === 'form' ? PenLine : FileText) : d.status === 'approved' ? Check : bad ? AlertCircle : Clock;
    return (
      <li key={r.id} className={`rounded-2xl p-4 sm:p-5 flex flex-wrap sm:flex-nowrap gap-x-4 gap-y-3 items-start sm:items-center ${bad ? 'bg-[#fdecea]' : 'bg-[#eef3fc]'}`}>
        <span aria-hidden="true" className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center ${!d ? 'bg-[#fff] text-[#0063e6]' : d.status === 'approved' ? 'bg-[#1e6b34] text-[#fff]' : bad ? 'bg-[#b42318] text-[#fff]' : 'bg-[#0063e6] text-[#fff]'}`}><Icon className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-semibold text-[#0a1f44]">{r.label}</p>
          {d ? (
            <p className={`text-sm mt-0.5 font-semibold ${d.status === 'approved' ? 'text-[#1e6b34]' : bad ? 'text-[#b42318]' : 'text-[#0052cc]'}`}>{DOC_STATUS_LABEL[d.status]}</p>
          ) : r.help && <p className="text-sm text-[#0d1522]/70 mt-0.5">{r.help}</p>}
          {bad && d.review_note && <p className="mt-1.5 text-sm text-[#0d1522]">Admisiones: {d.review_note}</p>}
          {d && (
            <a href={`/api/students/files/${d.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-1 min-h-8 text-sm text-[#0052cc] hover:underline max-w-full">
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{d.file_name}</span>
              <span className="text-[#0d1522]/70 shrink-0">({kb(d.size_bytes)})</span>
            </a>
          )}
          {errors[key] && <p role="alert" className="mt-1.5 text-sm text-[#b42318]">{errors[key]}</p>}
        </div>
        {editable && d?.status !== 'approved' && (
          <div className="w-full sm:w-auto shrink-0 grid">
            {r.kind === 'form' ? (
              <Link href={STUDENT_FORM_PATH} className={`inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-5 text-sm font-semibold transition-colors ${d && !bad ? 'bg-[#fff] text-[#0a1f44] ring-1 ring-[#0a1f44]/15 hover:ring-[#0063e6]/50' : 'bg-[#0063e6] text-[#fff] hover:bg-[#0052cc]'}`}>{d ? 'Cambiar' : 'Rellenar'}<span className="sr-only"> {r.label}</span></Link>
            ) : (
              <FilePicker label={d ? 'Cambiar' : 'Subir'} about={r.label} variant={(d && !bad) || (!d && !r.required) ? 'ghost' : 'primary'} busy={busyId === key} progress={progress} onFile={(f) => upload(key, f, 'doc', (path) => post('/api/students/documents', { requirementId: r.id, path, fileName: f.name }))} />
            )}
          </div>
        )}
      </li>
    );
  };

  const open = p.status === 'draft' || p.status === 'needs_changes';
  const first = p.name.trim().split(/\s+/)[0];
  // El edificio: una planta por documento obligatorio (seis como mucho), la revisión y la decisión
  const plants = Math.min(6, Math.max(1, prog.required));
  const built = p.status === 'accepted' ? plants + 2 : p.status === 'submitted' ? plants : Math.min(plants, Math.floor(((prog.required - prog.missing.length) / Math.max(1, prog.required)) * plants));
  const groups = [
    { title: 'Obligatorio', list: p.requirements.filter((r) => r.required) },
    { title: 'Si lo tienes, súbelo también', list: p.requirements.filter((r) => !r.required) },
  ].filter((g) => g.list.length > 0);

  return (
    <>
      {/* Estado */}
      <section aria-labelledby="estado" className="field-navy overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 md:px-6 pt-9 md:pt-12 pb-9 md:pb-10">
          <div className="grid md:grid-cols-[minmax(0,1fr)_260px] gap-x-10 items-center">
            <div>
              <p className="text-[#c9d9f0]">{first ? `Hola, ${first}. ` : ''}{p.program}{p.cohort ? `, empieza el ${dateLabel(p.cohort.starts_at)}` : ''}</p>
              <h1 id="estado" className="font-kinetic font-bold text-[2rem] leading-[1.1] md:text-5xl mt-3 text-balance">{headline[p.status]}</h1>
              <p className="text-[#c9d9f0] text-lg leading-relaxed mt-4 max-w-xl">{sub[p.status]}</p>
              {todo && (
                <Link href={todo.href} className="btn btn-cta !pr-7 min-h-[52px] mt-7">{todo.label} <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
              )}
            </div>
            {steps.length > 0 && p.status !== 'rejected' && <AdmissionBuilding floors={plants + 2} done={built} className="hidden md:block w-full max-h-[340px]" />}
          </div>
          {steps.length > 0 && (
            <div className="mt-9 flex items-center gap-4">
            <ol className="flex-1 grid gap-4 sm:grid-cols-3 sm:gap-5" aria-label="Estado de tu candidatura">
              {steps.map((x, i) => (
                <li key={x.label} aria-current={x.state === 'now' ? 'step' : undefined} className={`flex sm:block items-start gap-3 sm:border-t-[3px] sm:pt-3 ${x.state === 'done' ? 'border-[#7db4ff]' : x.state === 'now' ? 'border-[#ffba08]' : 'border-[#fff]/20'}`}>
                  <span aria-hidden="true" className={`sm:hidden w-7 h-7 mt-0.5 shrink-0 rounded-full grid place-items-center text-sm font-bold ${x.state === 'done' ? 'bg-[#7db4ff] text-[#0a1f44]' : x.state === 'now' ? 'bg-[#ffba08] text-[#0a1f44]' : 'ring-1 ring-[#fff]/35 text-[#c9d9f0]'}`}>{x.state === 'done' ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}</span>
                  <span>
                    <span className="font-semibold inline-flex items-center gap-1.5">{x.state === 'done' && <Check className="hidden sm:block w-4 h-4 text-[#7db4ff]" strokeWidth={3} aria-hidden="true" />}{x.label}<span className="sr-only">{x.state === 'done' ? ', hecho' : x.state === 'now' ? ', en curso' : ', pendiente'}</span></span>
                    <span className={`block text-sm mt-0.5 ${x.state === 'now' ? 'text-[#fff]' : 'text-[#c9d9f0]'}`}>{x.text}{x.state === 'done' && when[i] ? ` el ${dateLabel(when[i]!)}` : ''}</span>
                  </span>
                </li>
              ))}
            </ol>
            {p.status !== 'rejected' && <AdmissionBuilding floors={plants + 2} done={built} className="sm:hidden w-[118px] shrink-0 -mr-2" />}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 md:px-6 py-9 md:py-12 grid gap-9">
        {notice && <p role="status" className="rounded-xl bg-[#e6f4ea] text-[#1e6b34] px-4 py-3 font-semibold">{notice}</p>}
        {p.call && <CallCard call={p.call} />}
        {p.access && p.access !== 'not_started' && <CampusCard access={p.access} />}

        <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-9 lg:gap-12 items-start">
          {/* Documentación */}
          <section aria-labelledby="docs">
            <h2 id="docs" className="scroll-mt-6 font-kinetic font-bold text-2xl text-[#0a1f44]">Tus documentos</h2>
            {p.noDocs ? (
              <p className="mt-4 rounded-2xl bg-[#eef3fc] p-6 text-[#0d1522]/75">No tienes que subir nada.</p>
            ) : p.requirements.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-[#eef3fc] p-6 text-[#0d1522]/75">El equipo de admisiones está preparando la lista de documentos. Te avisaremos por email.</p>
            ) : (
              <>
                <p className="text-sm text-[#0d1522]/70 mt-1.5">En PDF o foto (JPG, PNG, HEIC), hasta 15 MB. Solo los ve el equipo de admisiones.</p>
                {groups.map((g) => (
                  <div key={g.title} className="mt-7">
                    <h3 className="text-sm font-semibold text-[#0a1f44]">{g.title}</h3>
                    <ul className="mt-3 grid gap-2.5">{g.list.map(docRow)}</ul>
                  </div>
                ))}
              </>
            )}
          </section>

          <aside className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:sticky lg:top-6">
            {open && (p.requirements.length > 0 || p.noDocs) && (
              <div id="enviar" className="scroll-mt-6 field-navy rounded-2xl p-6">
                <p className="font-kinetic font-bold text-xl leading-snug">{ready ? 'Todo listo para enviar' : 'Enviar a revisión'}</p>
                {prog.required > 0 && (
                  <>
                    <div className="mt-4 flex gap-1.5" aria-hidden="true">{Array.from({ length: prog.required }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < prog.required - prog.missing.length ? 'bg-[#7db4ff]' : 'bg-[#fff]/20'}`} />)}</div>
                    <p className="text-sm mt-2 tabular-nums">{prog.required - prog.missing.length} de {prog.required} {prog.required === 1 ? 'obligatorio' : 'obligatorios'}</p>
                  </>
                )}
                <p className="text-sm text-[#c9d9f0] mt-3">{ready ? 'Admisiones revisará tu solicitud y te escribirá por email.' : `Te falta: ${prog.missing.map((m) => m.label).join(', ')}.`}</p>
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
                  className="btn btn-cta !pr-7 w-full justify-center min-h-[52px] mt-5 disabled:!bg-[#fff]/10 disabled:!text-[#c9d9f0] disabled:cursor-not-allowed"
                >
                  {submitting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />} Enviar solicitud
                </button>
                {errors.submit && <p role="alert" className="text-sm text-[#ffb4a8] mt-3">{errors.submit}</p>}
              </div>
            )}

            {/* Convocatoria (solo mientras la completa) */}
            {open && p.cohorts.length > 1 && (
              <label className="grid gap-2 font-semibold text-[#0a1f44]">
                ¿Cuándo quieres empezar?
            <select
              defaultValue={p.cohort?.id || ''}
              onChange={async (e) => {
                const res = await fetch('/api/students/application', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cohortId: e.target.value }) });
                if (res.ok) router.refresh();
                else setErrors((x) => ({ ...x, cohort: 'No se pudo cambiar la convocatoria.' }));
              }}
              className="w-full h-12 rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] cursor-pointer focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25"
            >
              {p.cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {dateLabel(c.starts_at)}
                </option>
              ))}
            </select>
                {errors.cohort && <span role="alert" className="text-sm font-normal text-[#b42318]">{errors.cohort}</span>}
              </label>
            )}

            <div>
              <h2 className="font-semibold text-[#0a1f44]">¿Necesitas ayuda?</h2>
              <p className="text-sm text-[#0d1522]/70 mt-1">Habla con el equipo de admisiones.</p>
              <ul className="mt-3 grid gap-1 text-[15px] font-semibold text-[#0052cc]">
                {[[CONTACT.whatsappHref, 'WhatsApp', MessageCircle], [CONTACT.phoneHref, CONTACT.phone, Phone], [`mailto:${CONTACT.email}`, CONTACT.email, Mail]].map(([href, label, Icon]) => {
                  const I = Icon as typeof Phone;
                  return <li key={href as string}><a href={href as string} {...(label === 'WhatsApp' ? { target: '_blank', rel: 'noreferrer' } : {})} className="inline-flex items-center gap-3 min-h-11 hover:underline"><I className="w-5 h-5" aria-hidden="true" /> {label as string}</a></li>;
                })}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
