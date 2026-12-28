'use client';

import { useId, useRef, useState } from 'react';
import { metaTrack } from '@/lib/metaPixel';
import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, Loader2 } from 'lucide-react';
import { BOOKING_PATH, BUDGET_OPTIONS, NEED_OPTIONS, TIMELINE_OPTIONS } from '@/lib/booking';
import PhoneField from '@/components/PhoneField';
import { readAttribution } from '@/lib/attribution';

const inputClass =
  'w-full bg-transparent border-b border-white/20 focus:border-[var(--signal)] outline-none py-3 text-lg transition-colors placeholder:text-white/25';
const labelClass = 'block text-xs uppercase tracking-widest text-white/40 mb-2';

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`px-4 py-2 rounded-full border text-sm transition-colors ${
        selected
          ? 'bg-[var(--signal)] border-[var(--signal)] text-black font-medium'
          : 'border-white/15 text-white/70 hover:border-white/40 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Solicitud de contacto: nos deja sus datos y admisiones le llama. No pide día y hora: quien quiera elegirla
 * tiene el enlace de reserva directa (/agendar-llamada). Se muestra en /contacto y en el diálogo de los botones
 * «Solicitar información», «Pedir propuesta»…
 */
export default function BookCallForm({
  businessName,
  pack,
  onClose,
}: {
  businessName: string;
  /** Programa por el que pregunta («Máster BIM Full Time · landing»…). Se guarda con el lead. */
  pack?: string;
  onClose?: () => void;
}) {
  // El formulario de la página y el diálogo pueden estar a la vez: los ids no pueden chocar
  const uid = useId();
  const [step, setStep] = useState<1 | 2>(1);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>('Escribe tu teléfono.');
  const [company, setCompany] = useState('');
  const [needs, setNeeds] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [timeline, setTimeline] = useState('');
  const [message, setMessage] = useState('');
  const [marketing, setMarketing] = useState(false);

  const [status, setStatus] = useState<'idle' | 'sending'>('idle');
  const [error, setError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const toggleNeed = (n: string) => setNeeds((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneError) return setError(phoneError);
    setStatus('sending');
    setError(null);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'call',
          name, email, phone, company,
          message: pack ? `Interés: ${pack}${message.trim() ? `\n${message.trim()}` : ''}` : message,
          answers: { needs, budget, timeline },
          marketing,
          // De dónde viene y desde qué página lo pide (para saber qué canal trae solicitudes)
          ...(readAttribution() ?? {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar. Inténtalo de nuevo.');
      // Lead = contacto conseguido; eventID evita duplicados con un posible envío desde servidor
      metaTrack('Lead', { content_name: pack || 'Llamada' }, data.id ? `lead-${data.id}` : undefined);
      setStep(2);
      topRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (err: any) {
      setError(err.message || 'No se pudo enviar. Inténtalo de nuevo.');
    } finally {
      setStatus('idle');
    }
  };

  return (
    <div ref={topRef}>
      {step === 1 && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6">
          {error && (
            <p role="alert" className="md:col-span-2 text-sm text-red-400">
              {error}
            </p>
          )}

          {pack && (
            <p className="md:col-span-2 text-sm rounded-2xl border border-[var(--signal)]/40 bg-[var(--signal)]/10 px-4 py-3">
              <span className="text-white/60">Interés:</span> <strong className="font-semibold">{pack}</strong>
            </p>
          )}

          <div>
            <label htmlFor={`${uid}-name`} className={labelClass}>Nombre</label>
            <input id={`${uid}-name`} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Tu nombre" />
          </div>
          <div>
            <label htmlFor={`${uid}-company`} className={labelClass}>Empresa <span className="normal-case tracking-normal text-white/25">(opcional)</span></label>
            <input id={`${uid}-company`} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass} placeholder="Tu empresa o centro" />
          </div>
          <div>
            <label htmlFor={`${uid}-email`} className={labelClass}>Email</label>
            <input id={`${uid}-email`} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="tu@empresa.com" />
          </div>
          <div>
            <label htmlFor={`${uid}-phone`} className={labelClass}>Teléfono</label>
            <PhoneField id={`${uid}-phone`} required value={phone} onChange={(full, problem) => { setPhone(full); setPhoneError(problem); }} className={inputClass} />
          </div>

          <fieldset className="md:col-span-2">
            <legend className={labelClass}>¿Qué te interesa? <span className="normal-case tracking-normal text-white/25">(elige las que quieras)</span></legend>
            <div className="flex flex-wrap gap-2">
              {NEED_OPTIONS.map((n) => (
                <Chip key={n} selected={needs.includes(n)} onClick={() => toggleNeed(n)}>{n}</Chip>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={labelClass}>Inversión aproximada</legend>
            <div className="flex flex-wrap gap-2">
              {BUDGET_OPTIONS.map((b) => (
                <Chip key={b} selected={budget === b} onClick={() => setBudget(budget === b ? '' : b)}>{b}</Chip>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={labelClass}>¿Cuándo quieres empezar?</legend>
            <div className="flex flex-wrap gap-2">
              {TIMELINE_OPTIONS.map((t) => (
                <Chip key={t} selected={timeline === t} onClick={() => setTimeline(timeline === t ? '' : t)}>{t}</Chip>
              ))}
            </div>
          </fieldset>

          <div className="md:col-span-2">
            <label htmlFor={`${uid}-message`} className={labelClass}>¿Algo más que debamos saber? <span className="normal-case tracking-normal text-white/25">(opcional)</span></label>
            <textarea id={`${uid}-message`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} className={`${inputClass} resize-none`} placeholder="Cuéntanos qué buscas en una frase" />
          </div>

          <label className="md:col-span-2 flex items-start gap-3 text-sm text-white/60 cursor-pointer">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="mt-0.5 w-4 h-4 shrink-0 accent-[var(--signal)] cursor-pointer"
            />
            <span>
              Quiero recibir por email novedades de formación y eventos de {businessName}. Puedo darme de baja cuando quiera.
            </span>
          </label>

          <div className="md:col-span-2 flex items-center justify-between flex-wrap gap-4 mt-2">
            <p className="text-xs text-white/30 max-w-xs">
              Al enviar aceptas que {businessName} te contacte por teléfono o email para atender tu solicitud.
            </p>
            <button
              type="submit"
              disabled={status === 'sending'}
              className="group inline-flex items-center gap-3 pl-6 pr-2 py-2 rounded-full bg-[var(--signal)] text-black hover:bg-[var(--signal-dim)] disabled:opacity-60 transition-colors"
            >
              <span className="text-sm font-medium tracking-wide">
                {status === 'sending' ? 'Enviando…' : 'Enviar solicitud'}
              </span>
              <span className="w-9 h-9 rounded-full bg-[#00132e] text-[var(--signal)] flex items-center justify-center group-hover:rotate-45 transition-transform">
                {status === 'sending' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpRight className="w-4 h-4" />}
              </span>
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <div role="status">
          <p className="flex items-start gap-2 text-base">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[var(--signal)]" aria-hidden="true" />
            <span>Gracias, {name.split(' ')[0]}. Hemos recibido tu solicitud: admisiones te contactará en las próximas horas laborables.</span>
          </p>
          <p className="mt-3 text-sm text-white/60">
            ¿Prefieres elegir tú el día y la hora?{' '}
            <Link href={BOOKING_PATH} className="text-[var(--signal)] underline underline-offset-4">
              Agenda la llamada aquí
            </Link>
            .
          </p>
          {onClose && (
            <div className="flex justify-end mt-5">
              <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-full border border-white/15 hover:border-white/40 text-sm transition-colors">
                Cerrar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
