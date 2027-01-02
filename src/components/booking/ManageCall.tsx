'use client';

import { useState } from 'react';
import { CalendarClock, Loader2, MessageCircle } from 'lucide-react';
import CallScheduler, { type BookedCall } from '@/components/booking/CallScheduler';
import CalendlyEmbed from '@/components/booking/CalendlyEmbed';
import { BOOKING_TZ, formatDateIn, formatTimeIn } from '@/lib/booking';
import { CONTACT } from '@/lib/bim';

/** Página personal de la llamada: la enseña con la hora de su país y deja cambiarla o cancelarla. */
export default function ManageCall({
  leadId,
  token,
  name,
  phone,
  closed,
  initialAt,
  initialTz,
  initialCountryName,
  calendly,
}: {
  /** La llamada se reservó en Calendly: cambiarla o cancelarla se hace en sus páginas */
  calendly?: { reschedule_url: string | null; cancel_url: string | null } | null;
  leadId: string;
  token: string;
  name: string;
  phone: string | null;
  closed: boolean;
  initialAt: string | null;
  initialTz: string;
  initialCountryName: string | null;
}) {
  const [at, setAt] = useState<string | null>(initialAt && new Date(initialAt).getTime() > Date.now() ? initialAt : null);
  const [tz, setTz] = useState(initialTz);
  const [countryName, setCountryName] = useState(initialCountryName);
  const [changing, setChanging] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const first = name.trim().split(/\s+/)[0] || '';
  const waHref = `${CONTACT.whatsappHref}?text=${encodeURIComponent(`Hola, soy ${name}. Os escribo por mi llamada con admisiones.`)}`;

  const onBooked = (b: BookedCall) => {
    setAt(b.at);
    setTz(b.tz);
    setCountryName(b.countryName);
    setChanging(false);
    setMsg(b.mode === 'moved' ? 'Hecho: hemos cambiado tu llamada. Te enviamos la nueva confirmación por email.' : 'Hecho: tu llamada está reservada. Te enviamos la confirmación por email.');
  };

  const cancel = async () => {
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch('/api/public/booking', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: leadId, token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo cancelar.');
      setAt(null);
      setConfirmCancel(false);
      setMsg('Tu llamada está cancelada. Si quieres, puedes reservar otra aquí mismo.');
    } catch (e: any) {
      setError(e.message || 'No se pudo cancelar.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mt-4">
      <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44]">
        {at ? `${first ? `${first}, ` : ''}tu llamada con admisiones` : `${first ? `${first}, ` : ''}elige tu llamada con admisiones`}
      </h1>

      {msg && (
        <p role="status" className="mt-5 rounded-xl bg-[#e8f5ec] text-[#14532d] px-4 py-3 text-[15px] font-medium">
          {msg}
        </p>
      )}

      {closed ? (
        <p className="mt-5 text-[#0d1522]/75 leading-relaxed">
          Esta solicitud está cerrada. Si quieres retomarla, escríbenos por WhatsApp y te ayudamos.
        </p>
      ) : at && !changing ? (
        <div className="mt-6 ui-card rounded-2xl bg-[#fff] p-5 md:p-6">
          <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-[#0063e6]">
            <CalendarClock className="w-4 h-4" aria-hidden="true" /> Llamada reservada
          </p>
          <p className="mt-2 text-2xl font-bold text-[#0a1f44]">
            {formatDateIn(at, tz)} · {formatTimeIn(at, tz)}
          </p>
          <p className="mt-1 text-[15px] text-[#0d1522]/65">
            {countryName ? `Hora de ${countryName}` : 'Tu hora'}
            {tz !== BOOKING_TZ && ` · ${formatTimeIn(at, BOOKING_TZ)} en Madrid`} · 30 minutos. Te llamamos{phone ? ` al ${phone}` : ''}.
          </p>

          {error && (
            <p role="alert" className="mt-4 text-[14px] font-semibold text-[#b42318]">
              {error}
            </p>
          )}

          {confirmCancel ? (
            <div className="mt-5 rounded-xl bg-[#fff8e6] p-4">
              <p className="text-[15px] font-medium text-[#0a1f44]">¿Seguro que quieres cancelar la llamada?</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={cancel} disabled={cancelling} className="btn btn-cta">
                  {cancelling ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null} Sí, cancelar
                </button>
                <button type="button" onClick={() => setConfirmCancel(false)} className="btn btn-ghost">
                  No, mantenerla
                </button>
              </div>
            </div>
          ) : calendly?.reschedule_url || calendly?.cancel_url ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {calendly.reschedule_url && (
                <a href={calendly.reschedule_url} className="btn btn-cta">
                  Cambiar día u hora
                </a>
              )}
              {calendly.cancel_url && (
                <a href={calendly.cancel_url} className="btn btn-ghost">
                  Cancelar llamada
                </a>
              )}
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => setChanging(true)} className="btn btn-cta">
                Cambiar día u hora
              </button>
              <button type="button" onClick={() => setConfirmCancel(true)} className="btn btn-ghost">
                Cancelar llamada
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6">
          <p className="mb-4 text-[#0d1522]/75 leading-relaxed">
            Una llamada de 30 minutos para conocer tu perfil y resolver tus dudas, sin compromiso. Elige el día y la hora en el horario de tu país.
          </p>
          <CalendlyEmbed
            leadId={leadId}
            token={token}
            source="enlace-personal"
            onBooked={onBooked}
            fallback={<CallScheduler leadId={leadId} token={token} phone={phone || undefined} currentAt={at} onBooked={onBooked} />}
          />
          {changing && (
            <button type="button" onClick={() => setChanging(false)} className="mt-4 text-[15px] underline text-[#0a1f44]/70">
              Mantener la hora que tenía
            </button>
          )}
        </div>
      )}

      <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-2 text-[15px] font-semibold text-[#0a1f44] underline underline-offset-4">
        <MessageCircle className="w-4 h-4" aria-hidden="true" /> ¿Dudas? Escríbenos por WhatsApp
      </a>
    </div>
  );
}
