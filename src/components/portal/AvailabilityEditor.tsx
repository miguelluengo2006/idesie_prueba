'use client';

import { useEffect, useState } from 'react';
import { CalendarOff, Check, Clock, Loader2, X } from 'lucide-react';
import { BOOKING_COUNTRIES, SLOT_OPTIONS, formatTimeIn, todayInBookingTz, zonedTimeToUtc, type Availability } from '@/lib/booking';
import { cn } from '@/lib/utils';

const DAYS: { key: string; short: string; long: string }[] = [
  { key: '1', short: 'L', long: 'Lunes' },
  { key: '2', short: 'M', long: 'Martes' },
  { key: '3', short: 'X', long: 'Miércoles' },
  { key: '4', short: 'J', long: 'Jueves' },
  { key: '5', short: 'V', long: 'Viernes' },
  { key: '6', short: 'S', long: 'Sábado' },
  { key: '0', short: 'D', long: 'Domingo' },
];

// Cómo se ve una hora de Madrid en algunos países, para decidir franjas pensando en Latinoamérica
const PREVIEW = ['MX', 'CO', 'AR'].map((c) => BOOKING_COUNTRIES.find((x) => x.code === c)!);

function localPreview(time: string, tz: string): string {
  // La hora de Madrid de hoy en ese país (el desfase cambia con los cambios de hora de cada sitio)
  return formatTimeIn(zonedTimeToUtc(todayInBookingTz(), time), tz);
}

/** Horario de llamadas que ofrece la web: franjas por día (hora de Madrid) y días cerrados. */
export default function AvailabilityEditor({ token, canEdit }: { token: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [avail, setAvail] = useState<Availability | null>(null);
  const [day, setDay] = useState('1');
  const [newDate, setNewDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!open || avail) return;
    fetch('/api/portal/booking-settings', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setAvail)
      .catch(() => setError('No se pudo cargar el horario.'));
  }, [open, avail, token]);

  const change = (next: Availability) => {
    setAvail(next);
    setDirty(true);
    setSaved(false);
  };

  const toggle = (t: string) => {
    if (!avail || !canEdit) return;
    const cur = avail.weekly[day] || [];
    const list = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort();
    change({ ...avail, weekly: { ...avail.weekly, [day]: list } });
  };

  const copyToWeekdays = () => {
    if (!avail) return;
    const list = avail.weekly[day] || [];
    change({ ...avail, weekly: { ...avail.weekly, '1': list, '2': list, '3': list, '4': list, '5': list } });
  };

  const addBlocked = () => {
    if (!avail || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    change({ ...avail, blockedDates: Array.from(new Set([...avail.blockedDates, newDate])).sort() });
    setNewDate('');
  };

  const save = async () => {
    if (!avail) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/booking-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(avail),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar.');
      setAvail(data);
      setDirty(false);
      setSaved(true);
    } catch (e: any) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  };

  const today = todayInBookingTz();
  const upcomingBlocked = avail?.blockedDates.filter((d) => d >= today) || [];
  const selected = avail?.weekly[day] || [];
  const weeklyCount = avail ? Object.values(avail.weekly).reduce((n, l) => n + l.length, 0) : 0;

  return (
    <section className="card-liquid rounded-3xl p-4 md:p-6 pn-in">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" />
          <span className="pn-title">Horario de llamadas en la web</span>
        </span>
        <span className="text-xs text-white/45">{open ? 'Cerrar' : 'Editar horario y festivos'}</span>
      </button>

      {open && (
        <div className="mt-5 space-y-6">
          {!avail && !error && (
            <p className="flex items-center gap-2 text-sm text-white/50">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Cargando…
            </p>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}

          {avail && (
            <>
              <div>
                <p className="text-sm text-white/60">
                  Marca las horas (de Madrid) a las que se puede reservar cada día. Cada franja es una llamada de 30 minutos y solo admite una
                  persona. La web enseña a cada visitante la hora de su país y no le ofrece horas de madrugada.
                </p>
                <div className="mt-4 grid grid-cols-7 gap-1.5" role="tablist" aria-label="Día de la semana">
                  {DAYS.map((d) => {
                    const n = avail.weekly[d.key]?.length || 0;
                    return (
                      <button
                        key={d.key}
                        type="button"
                        role="tab"
                        aria-selected={day === d.key}
                        aria-label={`${d.long}: ${n} franjas`}
                        onClick={() => setDay(d.key)}
                        className={cn(
                          'rounded-2xl py-2 text-center transition-colors',
                          day === d.key ? 'bg-[var(--signal)] text-black' : 'bg-white/[0.04] hover:bg-white/[0.08] text-white/80'
                        )}
                      >
                        <span className="block text-sm font-semibold">{d.short}</span>
                        <span className={cn('block text-[11px]', day === d.key ? 'text-black/60' : 'text-white/40')}>{n || '—'}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {SLOT_OPTIONS.map((t) => {
                    const on = selected.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        disabled={!canEdit}
                        onClick={() => toggle(t)}
                        title={PREVIEW.map((c) => `${c.name.split(' (')[0]}: ${localPreview(t, c.tz)}`).join(' · ')}
                        className={cn(
                          'rounded-xl py-2 text-sm tabular-nums transition-colors disabled:cursor-not-allowed',
                          on ? 'bg-[var(--signal)]/90 text-black font-semibold' : 'bg-white/[0.04] text-white/55 hover:bg-white/[0.1]'
                        )}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>

                {selected.length > 0 && (
                  <p className="mt-3 text-xs text-white/45">
                    En Latinoamérica hoy:{' '}
                    {PREVIEW.map((c) => `${c.name.split(' (')[0]} ${localPreview(selected[0], c.tz)}–${localPreview(selected[selected.length - 1], c.tz)}`).join(' · ')}
                  </p>
                )}

                {canEdit && ['1', '2', '3', '4', '5'].includes(day) && (
                  <button type="button" onClick={copyToWeekdays} className="mt-3 text-xs text-white/55 underline underline-offset-4 hover:text-white">
                    Usar estas horas de lunes a viernes
                  </button>
                )}
              </div>

              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarOff className="w-4 h-4 text-white/50" aria-hidden="true" /> Días cerrados (festivos, vacaciones)
                </h3>
                {canEdit && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="date"
                      value={newDate}
                      min={today}
                      onChange={(e) => setNewDate(e.target.value)}
                      className="rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-sm [color-scheme:dark]"
                      aria-label="Día que no se puede reservar"
                    />
                    <button type="button" onClick={addBlocked} disabled={!newDate} className="rounded-xl bg-white/[0.08] hover:bg-white/[0.14] px-4 py-2 text-sm disabled:opacity-40">
                      Cerrar ese día
                    </button>
                  </div>
                )}
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {upcomingBlocked.length === 0 && <li className="text-xs text-white/40">Ningún día cerrado.</li>}
                  {upcomingBlocked.map((d) => (
                    <li key={d} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] pl-3 pr-1 py-1 text-xs">
                      {new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))}
                      {canEdit && (
                        <button
                          type="button"
                          aria-label={`Abrir de nuevo el ${d}`}
                          onClick={() => change({ ...avail, blockedDates: avail.blockedDates.filter((x) => x !== d) })}
                          className="w-5 h-5 grid place-items-center rounded-full hover:bg-white/10"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {canEdit && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <p className="text-xs text-white/45">
                    {weeklyCount === 0 ? 'Sin ninguna franja, la web no ofrecerá llamadas.' : 'Las llamadas ya reservadas no cambian.'}
                  </p>
                  <button
                    type="button"
                    onClick={save}
                    disabled={!dirty || saving}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--signal)] text-black px-5 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : saved ? <Check className="w-4 h-4" aria-hidden="true" /> : null}
                    {saved && !dirty ? 'Guardado' : 'Guardar horario'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
