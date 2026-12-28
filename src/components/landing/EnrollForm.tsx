'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import CallScheduler, { type BookedCall } from '@/components/booking/CallScheduler';
import { formatDateIn, formatTimeIn } from '@/lib/booking';
import { COMPARE, QUESTIONS, guideQuestions, lastQuestion, outcomeFor, recommend, type Quiz, type QuizKey } from '@/lib/enroll';
import SlabTower, { SlabBullet } from './SlabTower';
import PhoneField from '@/components/PhoneField';
import { CONTACT } from '@/lib/bim';
import { metaMatchData, metaTrack, metaTrackCustom } from '@/lib/metaPixel';
import { readAttribution } from '@/lib/attribution';
import { gaEvent } from '@/lib/googleAnalytics';

export const PROGRAMS = {
  presencial: { label: 'Presencial', interest: 'Máster BIM Presencial (Madrid)', short: 'Máster BIM Presencial' },
  online: { label: 'Online', interest: 'Máster BIM Online', short: 'Máster BIM Online' },
} as const;
export type ProgramKey = keyof typeof PROGRAMS;

/** Evento con el que los botones «Inscribirme al presencial / online» preseleccionan la modalidad del formulario. */
export const PROGRAM_EVENT = 'lx:program';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'] as const;
const UTM_STORE = 'lx-utm';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Atribución del anuncio: la primera visita manda, y se guarda por si el visitante navega antes de inscribirse. */
function readUtm(): Record<string, string> | undefined {
  const fromUrl: Record<string, string> = {};
  try {
    const q = new URLSearchParams(window.location.search);
    for (const k of UTM_KEYS) {
      const v = q.get(k);
      if (v) fromUrl[k] = v.slice(0, 200);
    }
    if (Object.keys(fromUrl).length) {
      sessionStorage.setItem(UTM_STORE, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const saved = sessionStorage.getItem(UTM_STORE);
    return saved ? JSON.parse(saved) : undefined;
  } catch {
    return Object.keys(fromUrl).length ? fromUrl : undefined;
  }
}

type Errors = Partial<Record<'name' | 'email' | 'phone', string>>;

function validate(v: { name: string; email: string }, phoneError: string | null): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = 'Escribe tu nombre.';
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Revisa el email: falta algo (por ejemplo, la @).';
  if (phoneError) e.phone = phoneError;
  return e;
}

type Step = QuizKey | 'result' | 'data';

/** Dos torres que crecen con cada respuesta: se ve hacia dónde va la recomendación antes de leerla. */
function Towers({ presencial, online, picked }: { presencial: number; online: number; picked: ProgramKey | null }) {
  return (
    <div className="flex items-end justify-center gap-8 lg:gap-10">
      {([['presencial', presencial], ['online', online]] as const).map(([k, n]) => (
        <div key={k} className={`w-[84px] lg:w-[168px] transition-opacity duration-300 ${picked && picked !== k ? 'opacity-40' : ''}`}>
          <SlabTower floors={1 + n} assemble className="w-full h-auto" />
          <p className="mt-1 lg:mt-3 -translate-x-[8%] text-center text-[15px] lg:text-[19px] font-semibold">{PROGRAMS[k].label}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Inscripción guiada: preguntas de un toque que se adaptan a lo que contesta, una recomendación con sus motivos y
 * un final distinto por modalidad (llamada en presencial; precio y reserva en online). Quien ya lo tiene claro se la salta.
 */
export default function EnrollForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [step, setStep] = useState<Step>('goal');
  /** Ya venía con la modalidad decidida: sin preguntas para elegir */
  const [direct, setDirect] = useState(false);
  const [program, setProgram] = useState<ProgramKey | null>(null);
  const [answers, setAnswers] = useState<Quiz>({});
  const [values, setValues] = useState({ name: '', email: '', phone: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [honey, setHoney] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);
  const [lead, setLead] = useState<{ id: string; token: string } | null>(null);
  const [talk, setTalk] = useState(false);
  const [booked, setBooked] = useState<BookedCall | null>(null);

  const [phoneError, setPhoneError] = useState<string | null>('Escribe tu teléfono.');
  const errors = validate(values, phoneError);
  const show = (k: keyof Errors) => (touched[k] ? errors[k] : undefined);

  const pathOf = (a: Quiz): Step[] => {
    const last = lastQuestion(program ?? recommend(a).program);
    return direct ? [last, 'data'] : [...guideQuestions(a), 'result', last, 'data'];
  };
  const path = pathOf(answers);
  const at = Math.max(0, path.indexOf(step));
  // Solo cuenta lo que se le ha preguntado en su camino (si vuelve atrás y cambia, lo demás se descarta)
  const quiz: Quiz = Object.fromEntries(path.filter((k): k is QuizKey => k in QUESTIONS && !!answers[k as QuizKey]).map((k) => [k, answers[k]]));
  const fit = recommend(quiz);

  const go = (s: Step) => {
    moved.current = true;
    setStep(s);
  };

  const startDirect = useCallback((p: ProgramKey) => {
    setDirect(true);
    setProgram(p);
    setStep(lastQuestion(p));
  }, []);

  // Los botones de cada modalidad abren el formulario con esa modalidad ya elegida
  useEffect(() => {
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<ProgramKey>).detail;
      if (p in PROGRAMS) startDirect(p);
    };
    window.addEventListener(PROGRAM_EVENT, onPick);
    const q = new URLSearchParams(window.location.search).get('modalidad');
    if (q === 'online' || q === 'presencial') startDirect(q);
    return () => window.removeEventListener(PROGRAM_EVENT, onPick);
  }, [startDirect]);

  // Al cambiar de pantalla, el foco va al título nuevo (lectores de pantalla) y se queda a la vista en el móvil
  useEffect(() => {
    if (!moved.current) return;
    const el = titleRef.current;
    el?.focus({ preventScroll: true });
    if (el && (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > window.innerHeight * 0.6)) el.scrollIntoView({ block: 'center' });
  }, [step, status, talk, booked]);

  const track = (what: string, value: string) => {
    metaTrackCustom('EnrollStep', { step: what, value });
    gaEvent('enroll_step', { step: what, value });
  };

  const answer = (k: QuizKey, value: string) => {
    const nextAnswers = { ...answers, [k]: value };
    setAnswers(nextAnswers);
    track(k, value);
    const next = pathOf(nextAnswers);
    go(next[next.indexOf(k) + 1]);
  };

  const choose = (p: ProgramKey) => {
    setProgram(p);
    track('result', p === fit.program ? `${p} (recomendado)` : p);
    go(lastQuestion(p));
  };

  const back = () => {
    if (at === 0) {
      // Entró directo a una modalidad: volver atrás le lleva a las preguntas para decidir
      setDirect(false);
      setProgram(null);
      go('goal');
      return;
    }
    const prev = path[at - 1];
    if (prev !== 'data' && prev !== lastQuestion(program ?? 'presencial') && !direct) setProgram(null);
    go(prev);
  };

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const blur = (k: keyof Errors) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!program) return;
    setTouched({ name: true, email: true, phone: true });
    const first = (['name', 'email', 'phone'] as const).find((k) => errors[k]);
    if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`#${CSS.escape(`${uid}-${first}`)}`)?.focus();
      return;
    }
    setStatus('sending');
    setServerError(null);
    const p = PROGRAMS[program];
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'proposal',
          source: 'landing',
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          interest: p.interest,
          quiz,
          page: '/landing',
          message: `Inscripción desde la landing: ${p.interest}.`,
          utm: readUtm(),
          origin: readAttribution()?.origin,
          website: honey,
          ...metaMatchData(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar. Inténtalo de nuevo.');
      metaTrack('Lead', { content_name: p.short }, data.id ? `lead-${data.id}` : undefined);
      gaEvent('generate_lead', { form: 'landing_inscripcion', program: p.short });
      if (data.id && data.token) setLead({ id: data.id, token: data.token });
      moved.current = true;
      setStatus('sent');
    } catch (err: any) {
      setServerError(err.message || 'No se pudo enviar. Inténtalo de nuevo.');
      setStatus('idle');
    }
  };

  const heading = 'display text-balance text-[clamp(1.45rem,2.5vw,2.25rem)] leading-[1.12] outline-none';

  const finished = () => {
    if (!program) return null;
    const p = PROGRAMS[program];
    const firstName = values.name.trim().split(/\s+/)[0];
    const outcome = outcomeFor(program, quiz);
    const waText = `Hola, soy ${values.name.trim()}. Acabo de inscribirme al ${p.short} en la web de IDESIE y tengo una duda: `;
    const whatsapp = (
      <a
        href={`${CONTACT.whatsappHref}?text=${encodeURIComponent(waText)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          metaTrack('Contact', { content_name: `WhatsApp · ${p.short}` });
          gaEvent('whatsapp_click', { place: 'tras_inscripcion', program: p.short });
        }}
        className="link mt-5 min-h-11 inline-flex items-center self-start text-[17px] font-semibold"
      >
        Tengo una duda, prefiero escribir por WhatsApp
      </a>
    );

    if (booked) {
      const place = booked.countryName ? ` (hora de ${booked.countryName})` : '';
      return (
        <div role="status" className="flex flex-col">
          <span className="w-12 h-12 grid place-items-center bg-[var(--blue)] text-[#fff] cut" aria-hidden="true"><Check className="w-6 h-6" strokeWidth={3} /></span>
          <h3 ref={titleRef} tabIndex={-1} className={`${heading} mt-6`}>{`Hecho, ${firstName}. Ya tienes tu llamada`}</h3>
          <p className="mt-5 text-[21px] leading-snug font-semibold">{formatDateIn(booked.at, booked.tz)}, a las {formatTimeIn(booked.at, booked.tz)}{place}</p>
          <p className="mt-3 text-[17px] leading-relaxed">Te hemos enviado los detalles a {values.email.trim()}. Desde ese correo puedes cambiar la hora o cancelarla.</p>
          {whatsapp}
        </div>
      );
    }

    // Sin id ni firma no se puede reservar desde aquí: el enlace público hace lo mismo
    const scheduler = lead ? (
      <div className="mt-6" style={{ colorScheme: 'light' }}>
        <CallScheduler
          leadId={lead.id}
          token={lead.token}
          phone={values.phone}
          onBooked={(b) => {
            metaTrack('Schedule', { content_name: p.short }, `call-${lead.id}`);
            gaEvent('call_booked', { place: 'landing', program: p.short });
            setBooked(b);
          }}
        />
      </div>
    ) : (
      <Link href="/agendar-llamada" className="btn-slab mt-6 self-start">Elegir día y hora</Link>
    );

    if (outcome === 'call' || talk) {
      return (
        <div className="flex flex-col">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>{`${firstName}, elige cuándo hablamos`}</h3>
          <p className="mt-4 text-[17px] leading-relaxed">Ya tenemos tus datos. Son 30 minutos con admisiones para ver tu perfil y resolver tus dudas, sin compromiso.</p>
          {scheduler}
          {whatsapp}
        </div>
      );
    }

    const talkButton = (label: string, main = false) => (
      <button type="button" onClick={() => { moved.current = true; setTalk(true); }} className={main ? 'btn-slab mt-6 w-full' : 'link mt-4 min-h-11 inline-flex items-center self-start text-[17px] font-semibold cursor-pointer'}>{label}</button>
    );

    if (outcome === 'buy') {
      return (
        <div className="flex flex-col">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>{`${firstName}, ya puedes reservar tu plaza`}</h3>
          <p className="mt-4 text-[17px] leading-relaxed">Todo se hace desde la web. Ahí ves el precio, qué incluye y cómo se reserva. Si prefieres hablarlo antes, elige día y hora.</p>
          <Link href="/tienda/master-bim-online" onClick={() => gaEvent('online_price_click', { place: 'tras_inscripcion' })} className="btn-slab mt-6 w-full">
            Ver precio y reservar plaza <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </Link>
          {talkButton('Prefiero hablar antes')}
          {whatsapp}
        </div>
      );
    }
    if (outcome === 'degree') {
      return (
        <div className="flex flex-col">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>{`Gracias, ${firstName}. Una cosa antes de seguir`}</h3>
          <p className="mt-4 text-[17px] leading-relaxed">Para entrar en el presencial hace falta titulación universitaria en arquitectura, ingeniería o equivalente. Si crees que tu formación o tu experiencia encajan, lo vemos contigo en una llamada.</p>
          {talkButton('Quiero que lo veamos', true)}
          {whatsapp}
        </div>
      );
    }
    return (
      <div className="flex flex-col">
        <h3 ref={titleRef} tabIndex={-1} className={heading}>{`Gracias, ${firstName}. Míralo con calma`}</h3>
        <p className="mt-4 text-[17px] leading-relaxed">Aquí tienes los módulos, el calendario y las herramientas del online. Cuando quieras dar el paso, reservas desde la web o hablas con nosotros.</p>
        <a href="#temario" onClick={() => window.dispatchEvent(new CustomEvent(PROGRAM_EVENT, { detail: program }))} className="btn-slab mt-6 w-full">Ver el programa online</a>
        {talkButton('Prefiero hablar con alguien')}
        {whatsapp}
      </div>
    );
  };

  const guided = !direct && !program;
  const question = step !== 'result' && step !== 'data' ? QUESTIONS[step] : null;
  const chosen = program ?? (step === 'result' ? fit.program : null);

  return (
    <div className="bg-[var(--ground-2)] cut-lg grid lg:grid-cols-12">
      <div className="lg:col-span-5 bg-[var(--paper)] px-6 pt-10 pb-6 md:px-10 lg:p-12 flex flex-col justify-between gap-6 lg:gap-10">
        <div>
          <h2 id="ins-title" className="display text-[clamp(1.9rem,3.6vw,3.4rem)] text-balance">{program ? `Máster BIM ${program}` : '¿Presencial u online?'}</h2>
          <p className={`mt-4 text-[17px] leading-relaxed text-[var(--paper-muted)] max-w-[34ch] ${step === 'goal' ? '' : 'hidden lg:block'}`}>
            {program ? (program === 'online' ? '12 meses, desde donde estés y a tu ritmo.' : '16 meses en Madrid, trabajando por la mañana y estudiando por la tarde.') : 'Contesta con un toque y te decimos cuál te encaja. Cada respuesta hace crecer una de las dos.'}
          </p>
        </div>
        <Towers presencial={direct ? (program === 'presencial' ? 5 : 1) : fit.presencial} online={direct ? (program === 'online' ? 5 : 1) : fit.online} picked={chosen} />
      </div>

      <div className="lg:col-span-7 px-6 py-8 md:p-10 lg:p-12 lg:min-h-[38rem] min-w-0">
        {status === 'sent' ? finished() : (
          <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col">
            <div className="h-1.5 bg-[var(--ground-3)]" role="progressbar" aria-label="Avance de la inscripción" aria-valuemin={0} aria-valuemax={path.length} aria-valuenow={at + 1}>
              <div className="h-full origin-left bg-[var(--blue)] transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${(at + 1) / path.length})` }} />
            </div>
            <div className="lg:min-h-11 mt-3">
              {(at > 0 || direct) && (
                <button type="button" onClick={back} className="-ml-1 min-h-11 inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer">
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" /> {at === 0 ? 'Ayúdame a decidir' : 'Atrás'}
                </button>
              )}
            </div>

            {question && (
              <fieldset key={step} className="step-in mt-3">
                <legend className="contents"><h3 ref={titleRef} tabIndex={-1} className={heading}>{question.title}</h3></legend>
                <p className="mt-3 text-[17px] leading-relaxed text-[var(--muted)] max-w-[46ch]">{question.hint}</p>
                <div className="mt-7 grid gap-2">
                  {question.options.map((o) => (
                    <button key={o} type="button" aria-pressed={answers[step as QuizKey] === o} onClick={() => answer(step as QuizKey, o)} className="opt cut">
                      {o} <ArrowRight className="opt-arrow w-5 h-5 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {step === 'goal' && guided && (
                  <p className="mt-6 flex flex-wrap items-center gap-x-5 text-[17px] text-[var(--muted)]">
                    <span>Ya lo tengo claro:</span>
                    {(['presencial', 'online'] as const).map((k) => (
                      <button key={k} type="button" onClick={() => { track('direct', k); moved.current = true; startDirect(k); }} className="link min-h-11 inline-flex items-center font-semibold text-[var(--blue)] cursor-pointer">{PROGRAMS[k].label.toLowerCase()}</button>
                    ))}
                  </p>
                )}
              </fieldset>
            )}

            {step === 'result' && (
              <div className="step-in mt-3">
                <h3 ref={titleRef} tabIndex={-1} className={heading}>Te encaja más el {fit.program}</h3>
                {fit.reasons.length > 0 ? (
                  <ul className="mt-5 space-y-2.5 text-[17px] leading-snug">
                    {fit.reasons.map((r) => <li key={r} className="flex gap-3"><SlabBullet className="w-4 h-4 mt-1 shrink-0" /><span>{r}</span></li>)}
                  </ul>
                ) : <p className="mt-4 text-[17px] leading-relaxed">Por tiempo es la opción más completa: trabajas en una empresa y estudias a la vez.</p>}
                {fit.note && <p className="mt-4 text-[17px] leading-relaxed text-[var(--muted)]">{fit.note}</p>}

                <table className="mt-7 w-full text-left text-[15px] leading-snug border-collapse">
                  <caption className="sr-only">Diferencias entre el presencial y el online</caption>
                  <thead>
                    <tr>
                      <td />
                      {(['presencial', 'online'] as const).map((k) => <th key={k} scope="col" className={`px-3 py-2.5 font-semibold ${fit.program === k ? 'bg-[var(--paper)]' : ''}`}>{PROGRAMS[k].label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARE.map((r) => (
                      <tr key={r.label} className="border-t border-[var(--ground-3)]">
                        <th scope="row" className="py-2.5 pr-2 font-normal text-[var(--muted)] align-top">{r.label}</th>
                        {(['presencial', 'online'] as const).map((k) => <td key={k} className={`px-3 py-2.5 align-top ${fit.program === k ? 'bg-[var(--paper)] font-semibold' : ''}`}>{r[k]}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" onClick={() => choose(fit.program)} className="btn-slab mt-7 w-full">Seguir con el {fit.program} <ArrowRight className="w-5 h-5" aria-hidden="true" /></button>
                <button type="button" onClick={() => choose(fit.program === 'online' ? 'presencial' : 'online')} className="link mt-3 min-h-11 inline-flex items-center text-[17px] font-semibold cursor-pointer">Prefiero el {fit.program === 'online' ? 'presencial' : 'online'}</button>
              </div>
            )}

      {step === 'data' && program && (
        <div className="step-in mt-3 flex flex-col gap-4">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>¿Cómo te localizamos?</h3>
          {(
            [
              { k: 'name', label: 'Nombre y apellidos', type: 'text', auto: 'name', ph: 'Cómo te llamas' },
              { k: 'email', label: 'Email', type: 'email', auto: 'email', ph: 'tu@email.com' },
            ] as const
          ).map((f) => {
            const err = show(f.k);
            return (
              <div key={f.k}>
                <label htmlFor={`${uid}-${f.k}`} className="block text-[15px] font-semibold mb-1.5">
                  {f.label}
                </label>
                <input
                  id={`${uid}-${f.k}`}
                  type={f.type}
                  autoComplete={f.auto}
                                    placeholder={f.ph}
                  value={values[f.k]}
                  onChange={set(f.k)}
                  onBlur={blur(f.k)}
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? `${uid}-${f.k}-err` : undefined}
                  className="field cut"
                />
                {err && (
                  <p id={`${uid}-${f.k}-err`} className="mt-1.5 text-[15px] font-semibold text-[#b42318]">
                    {err}
                  </p>
                )}
              </div>
            );
          })}
          <div>
            <label htmlFor={`${uid}-phone`} className="block text-[15px] font-semibold mb-1.5">Móvil con WhatsApp</label>
            <PhoneField
              id={`${uid}-phone`}
              value={values.phone}
              onChange={(full, problem) => {
                setValues((v) => ({ ...v, phone: full }));
                setPhoneError(problem);
              }}
              onBlur={() => values.phone && blur('phone')()}
              invalid={!!show('phone')}
              describedBy={show('phone') ? `${uid}-phone-err` : undefined}
              className="field cut"
            />
            {show('phone') && <p id={`${uid}-phone-err`} className="mt-1.5 text-[15px] font-semibold text-[#b42318]">{show('phone')}</p>}
          </div>

          {/* Señuelo para bots: las personas no lo ven */}
          <div className="absolute -left-[9999px]" aria-hidden="true">
            <label>
              Web
              <input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
            </label>
          </div>
          {serverError && <p role="alert" className="text-[15px] font-semibold text-[#b42318]">{serverError}</p>}
          <button type="submit" disabled={status === 'sending'} aria-describedby={`${uid}-legal`} className="btn-slab w-full min-h-14 mt-2 text-base disabled:opacity-80 disabled:cursor-wait">
            {status === 'sending' ? (
              <><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Enviando…</>
            ) : (
              <>{{ call: 'Elegir día y hora', degree: 'Continuar', buy: 'Ver cómo reservar', explore: 'Ver el programa' }[outcomeFor(program, quiz)]} <ArrowRight className="w-5 h-5" aria-hidden="true" /></>
            )}
          </button>
          <p id={`${uid}-legal`} className="text-[15px] leading-snug text-[var(--muted)]">
            Sin compromiso. Usaremos tus datos solo para gestionar tu inscripción. Más en la{' '}
            <Link href="/privacidad" className="link">política de privacidad</Link>.
          </p>
        </div>
      )}
          </form>
        )}
      </div>
    </div>
  );
}
