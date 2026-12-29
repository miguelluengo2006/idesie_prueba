'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Loader2, PenLine } from 'lucide-react';
import { DECLARATION, FORM_STEPS, LEGAL, LEVELS, LONG, PERSONAL, cleanForm, formErrors, type EnrolForm, type TextKey } from '@/lib/enrolForm';
import { STUDENT_APP_PATH } from '@/lib/students';

const field = 'h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25';
const area = `${field} !h-auto py-3 leading-relaxed resize-y`;
const label = 'flex flex-col gap-1.5 text-sm font-semibold text-[#0a1f44]';
const hint = 'text-sm text-[#0d1522]/65';

/** La solicitud de inscripción, por pasos. Se guarda al avanzar y, al firmar, se convierte en el PDF de IDESIE. */
export default function EnrolmentForm({ program, initial, today, note }: { program: string; initial: EnrolForm; today: string; note: string }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<{ step: number; field: string; message: string }[]>([]);
  const [busy, setBusy] = useState<'save' | 'sign' | null>(null);
  const [failed, setFailed] = useState('');
  const head = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    head.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const set = (k: keyof EnrolForm, v: unknown) => { setErrors((e) => e.filter((x) => x.field !== k)); setF((p) => ({ ...p, [k]: v })); };
  const row = (k: 'studies' | 'languages', i: number, o: object) => { setErrors((e) => e.filter((x) => !x.field.startsWith(k))); setF((p) => ({ ...p, [k]: (p[k] as object[]).map((r, j) => (j === i ? { ...r, ...o } : r)) })); };
  const err = (name: string) => errors.find((e) => e.field === name)?.message;
  const Msg = ({ name }: { name: string }) => (err(name) ? <span id={`e-${name}`} role="alert" className="text-sm font-normal text-[#b42318]">{err(name)}</span> : null);
  const aria = (name: string) => ({ 'aria-invalid': !!err(name) || undefined, 'aria-describedby': err(name) ? `e-${name}` : undefined });

  const call = async (method: 'PUT' | 'POST') => {
    setFailed('');
    const res = await fetch('/api/students/form', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (res?.ok) return true;
    setFailed(json?.error || 'No hay conexión. Tus respuestas siguen aquí: inténtalo de nuevo.');
    return false;
  };
  const go = async (to: number) => {
    const wrong = formErrors(cleanForm(f), today).filter((e) => e.step === step);
    setErrors(to > step ? wrong : []);
    if (to > step && wrong.length) return;
    setBusy('save');
    const ok = await call('PUT');
    setBusy(null);
    if (ok) setStep(to);
  };
  const sign = async () => {
    const wrong = formErrors(cleanForm(f), today);
    setErrors(wrong);
    if (wrong.length) { if (wrong[0].step !== step) setStep(wrong[0].step); return; }
    setBusy('sign');
    if (await call('POST')) { router.push(STUDENT_APP_PATH); router.refresh(); } else setBusy(null);
  };
  const leave = async () => {
    setBusy('save');
    if (await call('PUT')) { router.push(STUDENT_APP_PATH); router.refresh(); } else setBusy(null);
  };
  const long = (k: keyof typeof LONG, text: string, rows: number, help?: string) => (
    <label className={label}>{text}{help && <span className={`${hint} font-normal`}>{help}</span>}
      <textarea rows={rows} maxLength={LONG[k]} value={f[k]} onChange={(e) => set(k, e.target.value)} className={area} />
    </label>
  );

  return (
    <div className="grid gap-7">
      <div>
        <Link href={STUDENT_APP_PATH} className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold text-[#0052cc] hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Mi candidatura</Link>
        <p className="mt-3 text-xs font-semibold tracking-[0.22em] uppercase text-[#0063e6]">{program}</p>
        <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44] mt-3">Solicitud de inscripción</h1>
        <p className="text-[#0d1522]/70 mt-2">Se guarda cada vez que avanzas. Puedes dejarla y seguir otro día.</p>
        {note && <p className="mt-4 rounded-xl bg-[#fdecea] text-[#b42318] px-4 py-3 text-sm"><span className="font-semibold">Admisiones te pide un cambio:</span> {note}</p>}
      </div>

      <div className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5 sm:p-7 grid gap-6">
        <div>
          <p className="text-sm text-[#0d1522]/65 tabular-nums">Paso {step + 1} de {FORM_STEPS.length}</p>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">{FORM_STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[#0063e6]' : 'bg-[#0a1f44]/12'}`} />)}</div>
          <h2 ref={head} tabIndex={-1} className="mt-5 font-kinetic font-bold text-xl text-[#0a1f44] !outline-none">{FORM_STEPS[step]}</h2>
        </div>

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {PERSONAL.map((x) => (
              <label key={x.key} className={label}>
                <span>{x.label}{!x.required && <span className="font-normal text-[#0d1522]/65"> (opcional)</span>}</span>
                <input type={x.type || 'text'} value={f[x.key]} maxLength={x.max} autoComplete={x.auto || 'off'} max={x.type === 'date' ? today : undefined} onChange={(e) => set(x.key as TextKey, e.target.value)} className={field} {...aria(x.key)} />
                <Msg name={x.key} />
              </label>
            ))}
          </div>
        )}

        {step === 1 && (
          <>
            <p className={hint}>Escribe tus estudios universitarios. Con uno basta; los demás son opcionales.</p>
            {f.studies.map((s, i) => (
              <fieldset key={i} className="grid gap-4 sm:grid-cols-2 border-t border-[#0a1f44]/10 pt-5 first-of-type:border-0 first-of-type:pt-0">
                <legend className="sr-only">Estudios {i + 1}</legend>
                <label className={label}>Universidad<input value={s.institution} maxLength={90} onChange={(e) => row('studies', i, { institution: e.target.value })} className={field} {...(i === 0 ? aria('studies') : {})} /></label>
                <label className={label}>Título<input value={s.title} maxLength={80} onChange={(e) => row('studies', i, { title: e.target.value })} className={field} /></label>
                <label className={label}>Año en que lo terminaste<input value={s.year} maxLength={12} inputMode="numeric" onChange={(e) => row('studies', i, { year: e.target.value })} className={field} /></label>
                <label className={label}>Nota media<input value={s.grade} maxLength={12} onChange={(e) => row('studies', i, { grade: e.target.value })} className={field} /></label>
              </fieldset>
            ))}
            <Msg name="studies" />
            {long('extra', 'Formación extra (opcional)', 4, 'Posgrados, premios, becas y otros reconocimientos.')}
          </>
        )}

        {step === 2 && (
          <>
            {f.languages.map((l, i) => (
              <fieldset key={i} className="grid gap-4 grid-cols-2 sm:grid-cols-3">
                <legend className="sr-only">Idioma {i + 1}</legend>
                <label className={`${label} col-span-2 sm:col-span-1`}>Idioma<input value={l.language} maxLength={24} onChange={(e) => row('languages', i, { language: e.target.value })} className={field} {...aria(`languages-${i}`)} /></label>
                {(['spoken', 'written'] as const).map((k) => (
                  <label key={k} className={label}>{k === 'spoken' ? 'Nivel hablado' : 'Nivel escrito'}
                    <select value={l[k]} onChange={(e) => row('languages', i, { [k]: e.target.value })} className={`${field} cursor-pointer`}><option value="">Elige</option>{LEVELS.map((v) => <option key={v}>{v}</option>)}</select>
                  </label>
                ))}
                <span className="col-span-full empty:hidden"><Msg name={`languages-${i}`} /></span>
              </fieldset>
            ))}
            {long('languageCert', '¿Tienes algún título que acredite tu nivel de idioma? (opcional)', 3, 'En caso de ser así, especifícalo.')}
            {long('languageUse', '¿En tu trabajo diario te es necesario el manejo de algún idioma? ¿Con qué frecuencia lo utilizas? (opcional)', 3)}
          </>
        )}

        {step === 3 && long('experience', 'Experiencia profesional (opcional)', 12, 'Enumera de forma cronológica las empresas en las que has trabajado: sector, tu puesto, responsabilidades y años en la empresa.')}

        {step === 4 && (
          <>
            <p className="rounded-xl bg-[#e9f0fc] px-4 py-3 text-[#0a1f44]">{DECLARATION}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>Ciudad desde la que firmas<input value={f.place} maxLength={50} onChange={(e) => set('place', e.target.value)} className={field} {...aria('place')} /><Msg name="place" /></label>
              <label className={label}>Firma: tu nombre y apellidos<input value={f.signature} maxLength={160} autoComplete="off" onChange={(e) => set('signature', e.target.value)} className={`${field} italic`} {...aria('signature')} /><Msg name="signature" /></label>
            </div>
            <label className="flex items-start gap-3 text-sm text-[#0d1522]/80 cursor-pointer">
              <input type="checkbox" checked={f.accept} onChange={(e) => set('accept', e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-[#0063e6]" {...aria('accept')} />
              <span>He revisado mis respuestas, son ciertas y firmo esta solicitud.<span className="block"><Msg name="accept" /></span></span>
            </label>
            <details className="text-sm text-[#0d1522]/70"><summary className="min-h-11 flex items-center font-semibold text-[#0052cc] cursor-pointer">Cómo tratamos tus datos</summary>{LEGAL.map((t) => <p key={t} className="mb-2">{t}</p>)}<Link href="/privacidad" target="_blank" className="font-semibold text-[#0052cc] underline underline-offset-2">Política de privacidad</Link></details>
          </>
        )}

        {failed && <p role="alert" className="text-sm text-[#b42318]">{failed}</p>}
        <div className="flex flex-wrap items-center gap-3 border-t border-[#0a1f44]/10 pt-5">
          {step < FORM_STEPS.length - 1
            ? <button type="button" disabled={!!busy} onClick={() => go(step + 1)} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] !px-7 disabled:opacity-70">{busy === 'save' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : null} Siguiente <ArrowRight className="w-4 h-4" aria-hidden="true" /></button>
            : <button type="button" disabled={!!busy} onClick={sign} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] !px-7 disabled:opacity-70">{busy === 'sign' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <PenLine className="w-4 h-4" aria-hidden="true" />} {busy === 'sign' ? 'Guardando…' : 'Firmar solicitud'}</button>}
          {step > 0 && <button type="button" disabled={!!busy} onClick={() => go(step - 1)} className="min-h-11 px-4 font-semibold text-[#0a1f44] cursor-pointer">Atrás</button>}
          <button type="button" disabled={!!busy} onClick={leave} className="min-h-11 sm:ml-auto text-sm font-semibold text-[#0052cc] underline underline-offset-4 cursor-pointer">Guardar y seguir luego</button>
        </div>
      </div>
    </div>
  );
}
