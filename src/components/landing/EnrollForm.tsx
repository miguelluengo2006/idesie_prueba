'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import CallScheduler, { type BookedCall } from '@/components/booking/CallScheduler';
import { formatDateIn, formatTimeIn } from '@/lib/booking';
import { CANT_MOVE, QUESTIONS, outcomeFor, type Quiz } from '@/lib/enroll';
import { waRecipient } from '@/lib/phone';
import { CONTACT } from '@/lib/bim';
import { metaMatchData, metaTrack, metaTrackCustom } from '@/lib/metaPixel';
import { readAttribution } from '@/lib/attribution';
import { gaEvent } from '@/lib/googleAnalytics';

export const PROGRAMS = {
  presencial: { label: 'Presencial', hint: 'En Madrid, 16 meses. Trabajas por la mañana en una empresa y estudias por la tarde.', interest: 'Máster BIM Presencial (Madrid)', short: 'Máster BIM Presencial' },
  online: { label: 'Online', hint: 'Desde donde estés, 12 meses. A tu ritmo, con sesiones en directo.', interest: 'Máster BIM Online', short: 'Máster BIM Online' },
} as const;
export type ProgramKey = keyof typeof PROGRAMS;

/** Evento con el que los botones «Inscribirme al presencial / online» preseleccionan la modalidad del formulario. */
export const PROGRAM_EVENT = 'lx:program';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'] as const;
const UTM_STORE = 'lx-utm';

const PHONE_RE = /^[+()\d\s.-]{6,25}$/;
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

function validate(v: { name: string; email: string; phone: string }): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = 'Escribe tu nombre.';
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'Revisa el email: falta algo (por ejemplo, la @).';
  if (!PHONE_RE.test(v.phone.trim()) || v.phone.replace(/\D/g, '').length < 9) e.phone = 'Escribe un teléfono con WhatsApp, con prefijo si no es español.';
  // Sin prefijo no sabríamos a qué país escribirle por WhatsApp (10 cifras puede ser Colombia o México)
  else if (!waRecipient(v.phone)) e.phone = 'Añade el prefijo de tu país delante: por ejemplo +57 (Colombia) o +52 (México).';
  return e;
}

type Step = 'program' | 'q0' | 'q1' | 'data';
const STEPS: Step[] = ['program', 'q0', 'q1', 'data'];

/**
 * Inscripción por pasos: una pregunta por pantalla y un toque para avanzar. La modalidad decide las preguntas
 * y también el final: en presencial se elige la llamada; en online se ve el precio y se reserva, o se habla antes.
 */
export default function EnrollForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [step, setStep] = useState<Step>('program');
  const [program, setProgram] = useState<ProgramKey | null>(null);
  const [quiz, setQuiz] = useState<Quiz>({});
  const [values, setValues] = useState({ name: '', email: '', phone: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [honey, setHoney] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);
  const [lead, setLead] = useState<{ id: string; token: string } | null>(null);
  const [talk, setTalk] = useState(false);
  const [booked, setBooked] = useState<BookedCall | null>(null);

  const errors = validate(values);
  const show = (k: keyof Errors) => (touched[k] ? errors[k] : undefined);

  const go = useCallback((s: Step) => {
    moved.current = true;
    setStep(s);
  }, []);

  const pickProgram = useCallback((p: ProgramKey) => {
    setProgram(p);
    go('q0');
  }, [go]);

  // Los botones de cada modalidad abren el formulario con esa modalidad ya elegida. A quien ya va por sus datos no se le mueve
  useEffect(() => {
    const preselect = (p: ProgramKey) => {
      setProgram((prev) => {
        if (prev !== p) setStep('q0');
        else setStep((s) => (s === 'program' ? 'q0' : s));
        return p;
      });
    };
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<ProgramKey>).detail;
      if (p in PROGRAMS) preselect(p);
    };
    window.addEventListener(PROGRAM_EVENT, onPick);
    const q = new URLSearchParams(window.location.search).get('modalidad');
    if (q === 'online' || q === 'presencial') preselect(q);
    return () => window.removeEventListener(PROGRAM_EVENT, onPick);
  }, []);

  // Al cambiar de pantalla, el foco va al título nuevo (lectores de pantalla) y se queda a la vista en el móvil
  useEffect(() => {
    if (!moved.current) return;
    const el = titleRef.current;
    el?.focus({ preventScroll: true });
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'center' });
  }, [step, status, talk, booked]);

  const answer = (i: 0 | 1, value: string) => {
    if (!program) return;
    const q = QUESTIONS[program][i];
    setQuiz((z) => ({ ...z, [q.key]: value }));
    metaTrackCustom('EnrollStep', { program, step: q.key });
    gaEvent('enroll_step', { program, step: q.key });
    // Quien no puede venir a Madrid ve primero que existe el online
    if (value !== CANT_MOVE) go(i === 0 ? 'q1' : 'data');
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

  const heading = 'display text-[clamp(1.35rem,2.2vw,2rem)] leading-[1.12] outline-none text-white';

  if (status === 'sent' && program) {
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
        className="link mt-5 min-h-11 inline-flex items-center self-start text-[17px] font-semibold text-white"
      >
        Tengo una duda, prefiero escribir por WhatsApp
      </a>
    );

    if (booked) {
      const place = booked.countryName ? ` (hora de ${booked.countryName})` : '';
      return (
        <div role="status" className="flex flex-col">
          <span className="w-12 h-12 grid place-items-center bg-[#fff] text-[var(--blue)] cut" aria-hidden="true"><Check className="w-6 h-6" strokeWidth={3} /></span>
          <h3 ref={titleRef} tabIndex={-1} className={`${heading} mt-6`}>{`Hecho, ${firstName}. Ya tienes tu llamada`}</h3>
          <p className="mt-5 text-[21px] leading-snug font-semibold text-white">{formatDateIn(booked.at, booked.tz)}, a las {formatTimeIn(booked.at, booked.tz)}{place}</p>
          <p className="mt-3 text-[17px] leading-relaxed text-white">Te hemos enviado los detalles a {values.email.trim()}. Desde ese correo puedes cambiar la hora o cancelarla.</p>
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
      <Link href="/agendar-llamada" className="btn-slab on-blue mt-6 self-start">Elegir día y hora</Link>
    );

    if (outcome === 'call' || talk) {
      return (
        <div className="flex flex-col">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>{`${firstName}, elige cuándo hablamos`}</h3>
          <p className="mt-4 text-[17px] leading-relaxed text-white">Ya tenemos tus datos. Son 30 minutos con admisiones para ver tu perfil y resolver tus dudas, sin compromiso.</p>
          {scheduler}
          {whatsapp}
        </div>
      );
    }

    const talkButton = (label: string, main = false) => (
      <button type="button" onClick={() => { moved.current = true; setTalk(true); }} className={main ? 'btn-slab on-blue mt-6 w-full' : 'link mt-4 min-h-11 inline-flex items-center self-start text-[17px] font-semibold text-white cursor-pointer'}>{label}</button>
    );

    if (outcome === 'buy') {
      return (
        <div className="flex flex-col">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>{`${firstName}, ya puedes reservar tu plaza`}</h3>
          <p className="mt-4 text-[17px] leading-relaxed text-white">Todo se hace desde la web. Ahí ves el precio, qué incluye y cómo se reserva. Si prefieres hablarlo antes, elige día y hora.</p>
          <Link href="/tienda/master-bim-online" onClick={() => gaEvent('online_price_click', { place: 'tras_inscripcion' })} className="btn-slab on-blue mt-6 w-full">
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
          <p className="mt-4 text-[17px] leading-relaxed text-white">Para entrar en el presencial hace falta titulación universitaria en arquitectura, ingeniería o equivalente. Si crees que tu formación o tu experiencia encajan, lo vemos contigo en una llamada.</p>
          {talkButton('Quiero que lo veamos', true)}
          {whatsapp}
        </div>
      );
    }
    return (
      <div className="flex flex-col">
        <h3 ref={titleRef} tabIndex={-1} className={heading}>{`Gracias, ${firstName}. Míralo con calma`}</h3>
        <p className="mt-4 text-[17px] leading-relaxed text-white">Aquí tienes los módulos, el calendario y las herramientas del online. Cuando quieras dar el paso, reservas desde la web o hablas con nosotros.</p>
        <a href="#temario" onClick={() => window.dispatchEvent(new CustomEvent(PROGRAM_EVENT, { detail: program }))} className="btn-slab on-blue mt-6 w-full">Ver el programa online</a>
        {talkButton('Prefiero hablar con alguien')}
        {whatsapp}
      </div>
    );
  }

  const n = STEPS.indexOf(step);
  const qi = step === 'q0' ? 0 : step === 'q1' ? 1 : null;
  const question = program && qi !== null ? QUESTIONS[program][qi] : null;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col lg:min-h-[27rem]">
      <div className="flex items-center justify-between gap-4 min-h-11">
        {n > 0 ? (
          <button type="button" onClick={() => go(STEPS[n - 1])} className="-ml-1 min-h-11 inline-flex items-center gap-2 text-[15px] font-semibold text-white cursor-pointer">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" /> Atrás
          </button>
        ) : <span />}
        <p className="text-[15px] font-semibold text-white">{program && n > 0 ? `${PROGRAMS[program].label}, paso ${n + 1} de 4` : 'Paso 1 de 4'}</p>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={`h-1.5 ${i <= n ? 'bg-[#fff]' : 'bg-[var(--field)]'}`} />)}
      </div>

      {step === 'program' && (
        <fieldset className="mt-7">
          <legend className="contents"><h3 ref={titleRef} tabIndex={-1} className={heading}>¿Cómo quieres estudiar?</h3></legend>
          <div className="mt-6 grid gap-2">
            {(Object.keys(PROGRAMS) as ProgramKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={program === k} onClick={() => { metaTrackCustom('EnrollStep', { program: k, step: 'program' }); gaEvent('enroll_step', { program: k, step: 'program' }); pickProgram(k); }} className="opt cut !py-5">
                <span><span className="block text-[21px] font-bold">{PROGRAMS[k].label}</span><span className="block mt-1 text-[15px] leading-snug font-normal">{PROGRAMS[k].hint}</span></span>
                <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {question && qi !== null && (
        <fieldset className="mt-7" key={question.key}>
          <legend className="contents"><h3 ref={titleRef} tabIndex={-1} className={heading}>{question.title}</h3></legend>
          <div className="mt-6 grid gap-2">
            {question.options.map((o) => (
              <button key={o} type="button" aria-pressed={quiz[question.key] === o} onClick={() => answer(qi as 0 | 1, o)} className="opt cut">{o}</button>
            ))}
          </div>
          {question.key === 'madrid' && quiz.madrid === CANT_MOVE && (
            <div role="status" className="mt-5">
              <p className="text-[17px] leading-relaxed text-white">El presencial es en Madrid durante 16 meses. Si no puedes venir, tienes el online: lo haces desde donde estés.</p>
              <button type="button" onClick={() => pickProgram('online')} className="btn-slab on-blue mt-4 w-full">Seguir con el online <ArrowRight className="w-5 h-5" aria-hidden="true" /></button>
              <button type="button" onClick={() => go('data')} className="link mt-3 min-h-11 inline-flex items-center text-[17px] font-semibold text-white cursor-pointer">Me interesa el presencial igualmente</button>
            </div>
          )}
        </fieldset>
      )}

      {step === 'data' && program && (
        <div className="mt-7 flex flex-col gap-4">
          <h3 ref={titleRef} tabIndex={-1} className={heading}>¿Cómo te localizamos?</h3>
          {(
            [
              { k: 'name', label: 'Nombre y apellidos', type: 'text', auto: 'name', ph: 'Cómo te llamas' },
              { k: 'email', label: 'Email', type: 'email', auto: 'email', ph: 'tu@email.com' },
              { k: 'phone', label: 'Teléfono con WhatsApp', type: 'tel', auto: 'tel', ph: 'Con el prefijo de tu país: +34, +52, +57…' },
            ] as const
          ).map((f) => {
            const err = show(f.k);
            return (
              <div key={f.k}>
                <label htmlFor={`${uid}-${f.k}`} className="block text-[15px] font-semibold mb-1.5 text-white">
                  {f.label}
                </label>
                <input
                  id={`${uid}-${f.k}`}
                  type={f.type}
                  autoComplete={f.auto}
                  inputMode={f.k === 'phone' ? 'tel' : undefined}
                  placeholder={f.ph}
                  value={values[f.k]}
                  onChange={set(f.k)}
                  onBlur={blur(f.k)}
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? `${uid}-${f.k}-err` : undefined}
                  className="field cut"
                />
                {err && (
                  <p id={`${uid}-${f.k}-err`} className="mt-1.5 text-[15px] font-semibold text-[var(--warn)]">
                    {err}
                  </p>
                )}
              </div>
            );
          })}
          {/* Señuelo para bots: las personas no lo ven */}
          <div className="absolute -left-[9999px]" aria-hidden="true">
            <label>
              Web
              <input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
            </label>
          </div>
          {serverError && <p role="alert" className="text-[15px] font-semibold text-[var(--warn)]">{serverError}</p>}
          <button type="submit" disabled={status === 'sending'} aria-describedby={`${uid}-legal`} className="btn-slab on-blue w-full min-h-14 mt-2 text-base disabled:opacity-80 disabled:cursor-wait">
            {status === 'sending' ? (
              <><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Enviando…</>
            ) : (
              <>{{ call: 'Elegir día y hora', degree: 'Continuar', buy: 'Ver cómo reservar', explore: 'Ver el programa' }[outcomeFor(program, quiz)]} <ArrowRight className="w-5 h-5" aria-hidden="true" /></>
            )}
          </button>
          <p id={`${uid}-legal`} className="text-[15px] leading-snug text-[#e6efff]">
            Sin compromiso. Usaremos tus datos solo para gestionar tu inscripción. Más en la{' '}
            <Link href="/privacidad" className="link text-white">política de privacidad</Link>.
          </p>
        </div>
      )}
    </form>
  );
}
