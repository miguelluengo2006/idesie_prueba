'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Check, Loader2, MessageCircle } from 'lucide-react';
import PhoneField from '@/components/PhoneField';
import CallScheduler, { type BookedCall } from '@/components/booking/CallScheduler';
import { formatDateIn, formatTimeIn } from '@/lib/booking';
import { CONTACT } from '@/lib/bim';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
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

/** Inscripción en una pantalla: modalidad y tres datos. Después, seguir por WhatsApp o reservar la llamada. */
export default function EnrollForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const [program, setProgram] = useState<ProgramKey>('presencial');
  const [values, setValues] = useState({ name: '', email: '', phone: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [honey, setHoney] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);

  const [phoneError, setPhoneError] = useState<string | null>('Escribe tu teléfono.');
  const [lead, setLead] = useState<{ id: string; token: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [booked, setBooked] = useState<BookedCall | null>(null);

  /** El online aún no está abierto: solo se apunta para que le avisemos */
  const waitlist = program === 'online' && !ONLINE_OPEN;
  const errors = validate(values, phoneError);
  const show = (k: keyof Errors) => (touched[k] ? errors[k] : undefined);

  // Los botones de cada modalidad abren el formulario con esa modalidad ya elegida
  useEffect(() => {
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<ProgramKey>).detail;
      if (p in PROGRAMS) setProgram(p);
    };
    window.addEventListener(PROGRAM_EVENT, onPick);
    const fromHash = new URLSearchParams(window.location.search).get('modalidad');
    if (fromHash === 'online' || fromHash === 'presencial') setProgram(fromHash);
    return () => window.removeEventListener(PROGRAM_EVENT, onPick);
  }, []);

  useEffect(() => {
    if (status === 'sent') doneRef.current?.focus();
  }, [status, booked]);

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const blur = (k: keyof Errors) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
          page: '/landing',
          message: waitlist ? `Lista de espera desde la landing: ${p.interest}.` : `Inscripción desde la landing: ${p.interest}.`,
          utm: readUtm(),
          origin: readAttribution()?.origin,
          website: honey,
          ...metaMatchData(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar. Inténtalo de nuevo.');
      // La lista de espera no cuenta como inscripción: los anuncios aprenderían a traer gente que hoy no puede apuntarse
      if (waitlist) metaTrackCustom('Waitlist', { program: p.short });
      else metaTrack('Lead', { content_name: p.short }, data.id ? `lead-${data.id}` : undefined);
      gaEvent(waitlist ? 'join_waitlist' : 'generate_lead', { form: 'landing_inscripcion', program: p.short });
      if (data.id && data.token) setLead({ id: data.id, token: data.token });
      setStatus('sent');
    } catch (err: any) {
      setServerError(err.message || 'No se pudo enviar. Inténtalo de nuevo.');
      setStatus('idle');
    }
  };

  const p = PROGRAMS[program];
  const firstName = values.name.trim().split(/\s+/)[0];
  const waText = `Hola, soy ${values.name.trim()}. Acabo de enviar mi inscripción al ${p.short} desde la web de IDESIE y me interesa mucho la formación. ¿Me contáis los siguientes pasos?`;
  const waHref = `${CONTACT.whatsappHref}?text=${encodeURIComponent(waText)}`;

  if (status === 'sent' && waitlist) {
    return (
      <div role="status" className="flex flex-col h-full">
        <span className="w-12 h-12 grid place-items-center bg-white text-[var(--blue)] cut" aria-hidden="true"><Check className="w-6 h-6" strokeWidth={3} /></span>
        <h3 ref={doneRef} tabIndex={-1} className="display text-[clamp(1.5rem,2.4vw,2.25rem)] mt-6 outline-none">{`Apuntado, ${firstName}.`}</h3>
        <p className="mt-4 text-lg leading-relaxed text-white">El {p.short} todavía no está abierto. En cuanto lo esté, te avisamos por email o por WhatsApp. No tienes que hacer nada más.</p>
        <p className="mt-6 border-t border-white/25 pt-5 text-[17px] leading-relaxed text-white">¿Puedes venir a Madrid? El presencial sí tiene la inscripción abierta.</p>
        <button type="button" onClick={() => { setProgram('presencial'); setStatus('idle'); }} className="link mt-3 min-h-11 inline-flex items-center self-start text-[17px] font-semibold text-white cursor-pointer">Quiero inscribirme al presencial</button>
      </div>
    );
  }

  if (status === 'sent') {
    return (
      <div role="status" className="flex flex-col h-full">
        <span className="w-12 h-12 grid place-items-center bg-white text-[var(--blue)] cut" aria-hidden="true">
          <Check className="w-6 h-6" strokeWidth={3} />
        </span>
        <h3 ref={doneRef} tabIndex={-1} className="display text-[clamp(1.5rem,2.4vw,2.25rem)] mt-6 outline-none">
          {booked ? `Hecho, ${firstName}. Ya tienes tu llamada.` : `Inscripción recibida, ${firstName}.`}
        </h3>
        {booked ? (
          <>
            <p className="mt-4 text-xl font-semibold leading-snug text-white">{formatDateIn(booked.at, booked.tz)}, a las {formatTimeIn(booked.at, booked.tz)}{booked.countryName ? ` (hora de ${booked.countryName})` : ''}</p>
            <p className="mt-3 text-[17px] leading-relaxed text-white">Te hemos enviado los detalles a {values.email.trim()}. Desde ese correo puedes cambiar la hora o cancelarla.</p>
          </>
        ) : (
          <p className="mt-4 text-lg leading-relaxed text-white">El siguiente paso es hablar con admisiones sobre tu perfil y el {p.short}. Lo más rápido es por WhatsApp: el mensaje ya va escrito, solo tienes que enviarlo.</p>
        )}
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            metaTrack('Contact', { content_name: `WhatsApp · ${p.short}` });
            gaEvent('whatsapp_click', { place: 'tras_inscripcion', program: p.short });
          }}
          className={booked ? 'link mt-6 min-h-11 inline-flex items-center self-start text-[17px] font-semibold text-white' : 'btn-slab on-blue mt-6 w-full sm:w-auto self-start text-base min-h-14 px-6 whitespace-nowrap'}
        >
          {!booked && <MessageCircle className="w-5 h-5" aria-hidden="true" />}
          {booked ? 'Escribir por WhatsApp' : 'Continuar por WhatsApp'}
          {!booked && <ArrowRight className="w-5 h-5" aria-hidden="true" />}
        </a>
        {!booked && !picking && (lead ? (
          <button type="button" onClick={() => { setPicking(true); gaEvent('call_open', { place: 'landing', program: p.short }); }} className="link mt-4 min-h-11 inline-flex items-center gap-2 self-start text-[17px] font-semibold text-white cursor-pointer">
            <CalendarDays className="w-5 h-5" aria-hidden="true" /> Prefiero reservar una llamada
          </button>
        ) : (
          <Link href="/agendar-llamada" className="link mt-4 min-h-11 inline-flex items-center gap-2 self-start text-[17px] font-semibold text-white"><CalendarDays className="w-5 h-5" aria-hidden="true" /> Prefiero reservar una llamada</Link>
        ))}
        {!booked && picking && lead && (
          <div className="call-box mt-6 -mx-4 sm:mx-0">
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
        )}
        {!booked && !picking && (
          <p className="mt-6 border-t border-white/25 pt-5 text-[15px] leading-relaxed text-[#e6efff]">
            Si prefieres esperar, te escribimos nosotros en las próximas horas laborables. Te hemos enviado la confirmación a {values.email.trim()}.
          </p>
        )}
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4" aria-describedby={`${uid}-legal`}>
      <fieldset>
        <legend className="text-[15px] font-semibold mb-2 text-white">Modalidad</legend>
        <div className="seg">
          {(Object.keys(PROGRAMS) as ProgramKey[]).map((k) => (
            <label key={k} className="cut">
              <input type="radio" name="modalidad" value={k} checked={program === k} onChange={() => setProgram(k)} />
              {PROGRAMS[k].label}
            </label>
          ))}
        </div>
        {waitlist && <p role="status" className="mt-3 text-[15px] font-semibold leading-snug text-white">El online abre próximamente. Déjanos tus datos y te avisamos.</p>}
      </fieldset>

      {(
        [
          { k: 'name', label: 'Nombre y apellidos', type: 'text', auto: 'name', ph: 'Cómo te llamas' },
          { k: 'email', label: 'Email', type: 'email', auto: 'email', ph: 'tu@email.com' },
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

      <div>
        <label htmlFor={`${uid}-phone`} className="block text-[15px] font-semibold mb-1.5 text-white">Teléfono con WhatsApp</label>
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
        {show('phone') && <p id={`${uid}-phone-err`} className="mt-1.5 text-[15px] font-semibold text-[var(--warn)]">{show('phone')}</p>}
      </div>

      {/* Señuelo para bots: las personas no lo ven */}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Web
          <input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
        </label>
      </div>

      {serverError && (
        <p role="alert" className="text-[15px] font-semibold text-[var(--warn)]">
          {serverError}
        </p>
      )}

      <button type="submit" disabled={status === 'sending'} className="btn-slab on-blue w-full min-h-14 mt-2 text-base disabled:opacity-80 disabled:cursor-wait">
        {status === 'sending' ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Enviando…
          </>
        ) : (
          <>
            {waitlist ? 'Avísame cuando abra' : `Enviar inscripción al ${p.label.toLowerCase()}`} <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </>
        )}
      </button>
      <p className="text-[15px] font-semibold text-white">{waitlist ? 'Sin compromiso: solo te escribimos para avisarte.' : 'Sin compromiso: es el primer paso para hablar con admisiones.'}</p>
      <p id={`${uid}-legal`} className="text-[15px] leading-snug text-[#e6efff]">
        Usaremos tus datos solo para gestionar tu inscripción. Más en la{' '}
        <Link href="/privacidad" className="link text-white">
          política de privacidad
        </Link>
        .
      </p>
    </form>
  );
}
