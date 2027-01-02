'use client';

import { useId, useRef, useState } from 'react';
import { ArrowLeft, CalendarCheck, CheckCircle2, Loader2, MessageCircle } from 'lucide-react';
import PhoneField from '@/components/PhoneField';
import CallScheduler from '@/components/booking/CallScheduler';
import CalendlyEmbed from '@/components/booking/CalendlyEmbed';
import { BOOKING_TZ, NEED_OPTIONS, countryFromPhone, formatDateIn, formatTimeIn } from '@/lib/booking';
import { metaMatchData, metaTrack } from '@/lib/metaPixel';
import { gaEvent } from '@/lib/googleAnalytics';
import { readAttribution } from '@/lib/attribution';
import { CONTACT } from '@/lib/bim';
import Link from 'next/link';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Pick = { at: string; tz: string; country: string | null; countryName: string | null };

const field =
  'w-full rounded-xl border border-[#0a1f44]/15 bg-[#fff] px-3.5 py-3 text-[16px] text-[#0a1f44] placeholder:text-[#0a1f44]/35 focus:outline-none focus:ring-2 focus:ring-[#0063e6]';
const label = 'block text-[14px] font-semibold text-[#0a1f44] mb-1.5';

/**
 * Reserva directa de la llamada con admisiones, como un enlace de Calendly: primero elige el día y la hora
 * (en la hora de su país) y después deja sus datos. Se usa en /agendar-llamada y en los botones «Agendar llamada».
 */
export default function DirectBooking({ interest, source = 'agendar-llamada' }: { interest?: string; source?: string }) {
  // Con Calendly conectado se reserva en su widget; si no, con el calendario propio de la web
  return (
    <CalendlyEmbed
      source={source}
      campaign={interest}
      onBooked={(b) => {
        metaTrack('Schedule', { content_name: interest || 'Llamada' }, b.leadId ? `call-${b.leadId}` : undefined);
        gaEvent('call_booked', { form: source, via: 'calendly' });
      }}
      fallback={<OwnBooking interest={interest} source={source} />}
    />
  );
}

function OwnBooking({ interest, source }: { interest?: string; source: string }) {
  const uid = useId();
  const topRef = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>('Escribe tu teléfono.');
  const [need, setNeed] = useState(interest || '');
  const [marketing, setMarketing] = useState(false);
  const [honey, setHoney] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Si la hora se ocupa mientras rellena sus datos, el lead ya existe: el segundo intento solo reserva
  const [lead, setLead] = useState<{ id: string; token: string } | null>(null);

  const scrollTop = () => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });

  const onPick = (p: Pick) => {
    setPick(p);
    setSlotError(null);
    setStep(2);
    scrollTop();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pick) return;
    if (!name.trim()) return setError('Escribe tu nombre.');
    if (!EMAIL_RE.test(email.trim())) return setError('Revisa el email: falta algo (por ejemplo, la @).');
    if (phoneError) return setError(phoneError);
    setSending(true);
    setError(null);
    try {
      let current = lead;
      if (!current) {
        const res = await fetch('/api/public/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'call',
            booking: true,
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            message: need ? `Interés: ${need}` : 'Reserva desde el enlace de llamadas.',
            answers: { needs: need && NEED_OPTIONS.includes(need) ? [need] : [] },
            marketing,
            website: honey,
            ...(readAttribution() ?? {}),
            ...metaMatchData(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.id || !data.token) throw new Error(data.error || 'No se pudo enviar. Inténtalo de nuevo.');
        current = { id: data.id, token: data.token };
        setLead(current);
        metaTrack('Lead', { content_name: need || 'Llamada' }, `lead-${data.id}`);
      }
      const res = await fetch('/api/public/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: current.id, token: current.token, at: pick.at, tz: pick.tz, country: pick.country || countryFromPhone(phone)?.code || null, ...metaMatchData() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'slot_taken') {
          setSlotError('Esa hora se acaba de ocupar. Elige otra y confirmamos con tus mismos datos.');
          setPick(null);
          setRefreshKey((k) => k + 1);
          setStep(1);
          scrollTop();
          return;
        }
        throw new Error(data.error || 'No se pudo reservar. Inténtalo de nuevo.');
      }
      metaTrack('Schedule', { content_name: need || 'Llamada' }, `call-${current.id}`);
      gaEvent('call_booked', { form: source });
      setStep(3);
      scrollTop();
    } catch (err: any) {
      setError(err.message || 'No se pudo enviar. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const when = pick ? `${formatDateIn(pick.at, pick.tz)} · ${formatTimeIn(pick.at, pick.tz)}` : '';
  const madrid = pick && pick.tz !== BOOKING_TZ ? ` (${formatTimeIn(pick.at, BOOKING_TZ)} en Madrid)` : '';

  return (
    <div ref={topRef} className="scroll-mt-28">
      <ol className="flex items-center gap-2 mb-5 text-[13px] font-semibold" aria-label={`Paso ${Math.min(step, 2)} de 2`}>
        {['Día y hora', 'Tus datos'].map((t, i) => {
          const n = i + 1;
          const on = step >= n;
          return (
            <li key={t} className="flex items-center gap-2" aria-current={step === n ? 'step' : undefined}>
              <span className={`w-6 h-6 rounded-full grid place-items-center text-[12px] ${on ? 'bg-[#0063e6] text-[#fff]' : 'ring-1 ring-current opacity-50'}`}>{n}</span>
              <span className={on ? '' : 'opacity-50'}>{t}</span>
              {n === 1 && <span className="w-8 h-px bg-current opacity-25" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      {/* Paso 1: se queda montado al ir a los datos, para no perder el país ni el día elegidos */}
      <div className={step === 1 ? '' : 'hidden'}>
        <CallScheduler onPick={onPick} initialPick={pick?.at} error={slotError} refreshKey={refreshKey} />
      </div>

      {step === 2 && pick && (
        <form onSubmit={submit} noValidate className="rounded-2xl bg-[#fff] text-[#0a1f44] p-4 sm:p-6 ring-1 ring-[#0a1f44]/10 shadow-[0_8px_24px_-12px_rgba(10,31,68,.25)]">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#eef3fc] px-4 py-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              <CalendarCheck className="w-5 h-5 text-[#0063e6]" aria-hidden="true" />
              {when}
              <span className="font-normal text-[#0a1f44]/60">{pick.countryName ? `hora de ${pick.countryName}` : ''}{madrid}</span>
            </p>
            <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1 text-[14px] underline underline-offset-4 text-[#0a1f44]/70">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Cambiar
            </button>
          </div>

          <div className="mt-5 grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-name`} className={label}>Nombre y apellidos</label>
              <input id={`${uid}-name`} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Cómo te llamas" />
            </div>
            <div>
              <label htmlFor={`${uid}-email`} className={label}>Email</label>
              <input id={`${uid}-email`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="tu@email.com" />
            </div>
            <div>
              <label htmlFor={`${uid}-phone`} className={label}>Teléfono con WhatsApp</label>
              <PhoneField id={`${uid}-phone`} value={phone} onChange={(full, problem) => { setPhone(full); setPhoneError(problem); }} className={field} />
            </div>
            {!interest && (
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-need`} className={label}>
                  ¿Qué te interesa? <span className="font-normal text-[#0a1f44]/50">(opcional)</span>
                </label>
                <select id={`${uid}-need`} value={need} onChange={(e) => setNeed(e.target.value)} className={field}>
                  <option value="">Elige una opción</option>
                  {NEED_OPTIONS.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Señuelo para bots: las personas no lo ven */}
          <div className="absolute -left-[9999px]" aria-hidden="true">
            <label>
              Web
              <input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
            </label>
          </div>

          <label className="mt-4 flex items-start gap-3 text-[14px] text-[#0a1f44]/70 cursor-pointer">
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 w-4 h-4 shrink-0 accent-[#0063e6]" />
            <span>Quiero recibir por email novedades de formación y eventos de {CONTACT.name}. Puedo darme de baja cuando quiera.</span>
          </label>

          {error && (
            <p role="alert" className="mt-4 text-[14px] font-semibold text-[#b42318]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="mt-5 w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ffba08] text-[#0a1f44] font-bold text-[16px] disabled:opacity-60 hover:brightness-95 transition"
          >
            {sending ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <CalendarCheck className="w-5 h-5" aria-hidden="true" />}
            {sending ? 'Reservando…' : 'Confirmar llamada'}
          </button>
          <p className="mt-3 text-[13px] text-[#0a1f44]/60">
            Usaremos tus datos solo para esta llamada y tu solicitud. Más en la{' '}
            <Link href="/privacidad" className="underline">política de privacidad</Link>.
          </p>
        </form>
      )}

      {step === 3 && pick && (
        <div role="status" className="rounded-2xl bg-[#fff] text-[#0a1f44] p-5 sm:p-7 ring-1 ring-[#0a1f44]/10">
          <CheckCircle2 className="w-9 h-9 text-[#0063e6]" aria-hidden="true" />
          <h2 className="mt-3 text-2xl font-bold">Llamada reservada{name.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ''}</h2>
          <p className="mt-2 text-[17px] font-semibold">{when}</p>
          <p className="mt-1 text-[15px] text-[#0a1f44]/65">
            {pick.countryName ? `Hora de ${pick.countryName}` : 'Tu hora'}
            {madrid} · 30 minutos. Te llamamos al {phone.trim()}.
          </p>
          <p className="mt-4 text-[15px] text-[#0a1f44]/80">
            Te hemos enviado la confirmación a {email.trim()}, con la invitación para tu calendario y un enlace por si necesitas cambiarla.
          </p>
          <a
            href={`${CONTACT.whatsappHref}?text=${encodeURIComponent(`Hola, soy ${name.trim()}. Acabo de reservar una llamada con admisiones.`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 text-[15px] font-semibold underline underline-offset-4"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" /> ¿Quieres adelantar alguna duda? Escríbenos por WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
