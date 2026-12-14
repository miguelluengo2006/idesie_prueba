'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Globe2, Loader2, RefreshCw } from 'lucide-react';
import {
  BOOKING_COUNTRIES,
  BOOKING_TZ,
  countryByCode,
  countryFromPhone,
  countryFromTz,
  countryShortName,
  dayKeyIn,
  formatDateIn,
  formatTimeIn,
  isReasonableLocalHour,
} from '@/lib/booking';
import { metaMatchData } from '@/lib/metaPixel';

export interface BookedCall {
  at: string;
  tz: string;
  countryName: string | null;
  mode: 'booked' | 'moved';
}

const OTHER = 'OTHER';

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || BOOKING_TZ;
  } catch {
    return BOOKING_TZ;
  }
}

/**
 * Calendario propio para elegir la llamada con admisiones. Enseña los huecos libres en la hora del país de
 * la persona (lo adivina por el prefijo del teléfono o por su navegador, y se puede cambiar) y, al lado,
 * la hora de Madrid. Las horas de madrugada en su país no se ofrecen.
 */
export default function CallScheduler({
  leadId,
  token,
  phone,
  currentAt,
  onBooked,
  onPick,
  initialPick,
  error: externalError,
  refreshKey = 0,
}: {
  /** Sin lead (enlace público de reserva): se elige la hora y `onPick` la devuelve sin reservar todavía */
  leadId?: string;
  token?: string;
  /** Teléfono que escribió, para adivinar el país por el prefijo */
  phone?: string;
  /** Llamada que ya tiene (para cambiarla) */
  currentAt?: string | null;
  onBooked?: (b: BookedCall) => void;
  onPick?: (p: { at: string; tz: string; country: string | null; countryName: string | null }) => void;
  /** Hora ya elegida antes (al volver atrás desde los datos) */
  initialPick?: string | null;
  /** Error que viene de fuera (p. ej. la hora se ocupó mientras rellenaba sus datos) */
  error?: string | null;
  /** Cambiarlo vuelve a pedir los huecos */
  refreshKey?: number;
}) {
  const uid = useId();
  const [countryCode, setCountryCode] = useState<string>('ES');
  const [otherTz, setOtherTz] = useState<string>(BOOKING_TZ);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(initialPick || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dayPage, setDayPage] = useState(0);
  // Zona del dispositivo cuando coincide con el país elegido (Tijuana o Cancún no tienen la hora de Ciudad de México)
  const [device, setDevice] = useState<{ code: string; tz: string } | null>(null);

  // País inicial: el del prefijo del teléfono; si no, el de la zona horaria del navegador; si no, «otro» con esa zona
  useEffect(() => {
    const tz = browserTz();
    const byPhone = countryFromPhone(phone);
    const byTz = countryFromTz(tz);
    if (byTz) setDevice({ code: byTz.code, tz });
    if (byPhone) setCountryCode(byPhone.code);
    else if (byTz) setCountryCode(byTz.code);
    else {
      setCountryCode(OTHER);
      setOtherTz(tz);
    }
  }, [phone]);

  const country = countryCode === OTHER ? undefined : countryByCode(countryCode);
  const tz = country ? (device && device.code === country.code ? device.tz : country.tz) : otherTz;
  const showMadrid = tz !== BOOKING_TZ;

  const load = useCallback(async () => {
    setLoadError(null);
    setSlots(null);
    try {
      const qs = leadId && token ? `?lead=${encodeURIComponent(leadId)}&t=${encodeURIComponent(token)}` : '';
      const res = await fetch(`/api/public/booking/slots${qs}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar el calendario.');
      setSlots(Array.isArray(data.slots) ? data.slots : []);
    } catch (e: any) {
      setLoadError(e.message || 'No se pudo cargar el calendario.');
    }
  }, [leadId, token]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // Huecos agrupados por día de SU país. Si con el filtro de horas razonables no queda nada, se enseñan todos.
  const byDay = useMemo(() => {
    if (!slots) return [];
    const reasonable = slots.filter((s) => isReasonableLocalHour(s, tz));
    const list = reasonable.length ? reasonable : slots;
    const map = new Map<string, string[]>();
    for (const s of list) {
      const k = dayKeyIn(s, tz);
      map.set(k, [...(map.get(k) || []), s]);
    }
    return Array.from(map.entries()).map(([key, times]) => ({ key, times }));
  }, [slots, tz]);

  // Al cambiar de país o al cargar, se selecciona el primer día con huecos
  useEffect(() => {
    setPicked((p) => (p && byDay.some((x) => x.times.includes(p)) ? p : null));
    setDay((d) => {
      const withPick = picked ? byDay.find((x) => x.times.includes(picked))?.key : null;
      return withPick || (d && byDay.some((x) => x.key === d) ? d : byDay[0]?.key || null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byDay]);

  const PER_PAGE = 5;
  const pages = Math.max(1, Math.ceil(byDay.length / PER_PAGE));
  const visibleDays = byDay.slice(dayPage * PER_PAGE, dayPage * PER_PAGE + PER_PAGE);
  const times = byDay.find((d) => d.key === day)?.times || [];

  const confirm = async () => {
    if (!picked) return;
    if (onPick || !leadId || !token) {
      onPick?.({ at: picked, tz, country: country?.code || null, countryName: countryShortName(country) });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/public/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: leadId, token, at: picked, tz, country: country?.code || null, ...metaMatchData() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'slot_taken') {
          setPicked(null);
          load();
        }
        throw new Error(data.error || 'No se pudo reservar. Inténtalo de nuevo.');
      }
      onBooked?.({ at: data.at || picked, tz, countryName: countryShortName(country), mode: data.mode === 'moved' ? 'moved' : 'booked' });
    } catch (e: any) {
      setError(e.message || 'No se pudo reservar. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const dayLabel = (key: string) => {
    // Mediodía de ese día en su zona, para que el nombre del día no se desplace
    const [y, m, d] = key.split('-').map(Number);
    const ref = new Date(Date.UTC(y, m - 1, d, 12));
    const wd = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' }).format(ref).replace('.', '');
    const mo = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' }).format(ref).replace('.', '');
    return { wd: wd.charAt(0).toUpperCase() + wd.slice(1), d, mo };
  };

  return (
    <div className="rounded-2xl bg-[#fff] text-[#0a1f44] p-4 sm:p-6 ring-1 ring-[#0a1f44]/10 shadow-[0_8px_24px_-12px_rgba(10,31,68,.25)]">
      {/* País */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
        <div className="flex-1 min-w-0">
          <label htmlFor={`${uid}-country`} className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0a1f44]/70 mb-1.5">
            <Globe2 className="w-4 h-4" aria-hidden="true" /> Horas de tu país
          </label>
          <select
            id={`${uid}-country`}
            value={countryCode}
            onChange={(e) => {
              setCountryCode(e.target.value);
              if (e.target.value === OTHER) setOtherTz(browserTz());
              setDayPage(0);
            }}
            className="w-full rounded-xl border border-[#0a1f44]/15 bg-[#fff] px-3 py-2.5 text-[15px] font-medium focus:outline-none focus:ring-2 focus:ring-[#0063e6]"
          >
            {BOOKING_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
            <option value={OTHER}>Otro país (hora de este dispositivo)</option>
          </select>
        </div>
        <p className="text-[13px] text-[#0a1f44]/60 sm:pb-3">Llamada de 30 min · te llamamos nosotros</p>
      </div>

      <div className="mt-5" aria-live="polite">
        {loadError && (
          <div className="rounded-xl bg-[#fff4f2] text-[#8a1c0b] px-4 py-3 text-[14px] flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button type="button" onClick={load} className="inline-flex items-center gap-1 font-semibold underline">
              <RefreshCw className="w-4 h-4" aria-hidden="true" /> Reintentar
            </button>
          </div>
        )}

        {!loadError && !slots && (
          <div className="flex items-center justify-center gap-2 py-12 text-[15px] text-[#0a1f44]/60">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Buscando horas libres…
          </div>
        )}

        {slots && byDay.length === 0 && (
          <p className="rounded-xl bg-[#eef3fc] px-4 py-4 text-[15px]">
            Ahora mismo no quedan horas libres en las próximas semanas. Escríbenos por WhatsApp y te buscamos un hueco.
          </p>
        )}

        {byDay.length > 0 && (
          <>
            {/* Días */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDayPage((p) => Math.max(0, p - 1))}
                disabled={dayPage === 0}
                aria-label="Días anteriores"
                className="w-9 h-9 shrink-0 grid place-items-center rounded-full border border-[#0a1f44]/15 disabled:opacity-30 hover:border-[#0063e6]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <div role="radiogroup" aria-label="Día" className="grid grid-cols-5 gap-1.5 sm:gap-2 flex-1">
                {visibleDays.map(({ key }) => {
                  const l = dayLabel(key);
                  const on = key === day;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setDay(key);
                        setPicked(null);
                      }}
                      className={`rounded-xl border px-1 py-2 text-center transition-colors ${
                        on ? 'bg-[#0063e6] border-[#0063e6] text-[#fff]' : 'border-[#0a1f44]/12 hover:border-[#0063e6]'
                      }`}
                    >
                      <span className="block text-[11px] sm:text-[12px] font-semibold uppercase tracking-wide opacity-80">{l.wd}</span>
                      <span className="block text-[20px] font-bold leading-tight">{l.d}</span>
                      <span className="block text-[11px] sm:text-[12px] opacity-80">{l.mo}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setDayPage((p) => Math.min(pages - 1, p + 1))}
                disabled={dayPage >= pages - 1}
                aria-label="Días siguientes"
                className="w-9 h-9 shrink-0 grid place-items-center rounded-full border border-[#0a1f44]/15 disabled:opacity-30 hover:border-[#0063e6]"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Horas */}
            {day && (
              <fieldset className="mt-5">
                <legend className="text-[14px] font-semibold mb-2">{formatDateIn(times[0] || `${day}T12:00:00Z`, tz)}</legend>
                <div role="radiogroup" aria-label="Hora" className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {times.map((s) => {
                    const on = s === picked;
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setPicked(s)}
                        className={`rounded-xl border px-2 py-2.5 text-center transition-colors ${
                          on ? 'bg-[#0a1f44] border-[#0a1f44] text-[#fff]' : 'border-[#0a1f44]/12 hover:border-[#0063e6]'
                        }`}
                      >
                        <span className="block text-[17px] font-bold tabular-nums">{formatTimeIn(s, tz)}</span>
                        {showMadrid && <span className="block text-[11px] opacity-70 tabular-nums">Madrid {formatTimeIn(s, BOOKING_TZ)}</span>}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {(error || externalError) && (
              <p role="alert" className="mt-4 text-[14px] font-semibold text-[#b42318]">
                {error || externalError}
              </p>
            )}

            <button
              type="button"
              onClick={confirm}
              disabled={!picked || saving}
              className="mt-5 w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ffba08] text-[#0a1f44] font-bold text-[16px] disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95 transition"
            >
              {saving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Reservando…
                </>
              ) : picked ? (
                <>
                  <CalendarCheck className="w-5 h-5" aria-hidden="true" />
                  {currentAt ? 'Cambiar a' : onPick ? 'Continuar con' : 'Confirmar'} {formatDateIn(picked, tz).split(',')[0].slice(0, 3).toLowerCase()} {dayKeyIn(picked, tz).slice(8).replace(/^0/, '')} · {formatTimeIn(picked, tz)}
                </>
              ) : (
                'Elige una hora'
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
