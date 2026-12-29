'use client';

import { useEffect, useId, useState } from 'react';
import { Bell } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import { crm } from '@/components/portal/crmApi';
import { NOTICE_WAYS, generalNotices, noticeState, parseNotices, usesTemplate, type CallNotices as Notices } from '@/lib/callNotices';
import type { GisellaSettings } from '@/lib/gisellaSettings';

interface Config { settings: GisellaSettings; templates: { reminder: string | null; reminderMeet: string | null } }
const STATE = { done: 'Ya tramitado', late: 'Ya no da tiempo', pending: '' } as const;

/** Botón «Avisos» de una llamada: qué recordatorios recibe esa persona, por dónde y con o sin enlace. */
export default function CallNotices({ lead, token, now, onSaved }: { lead: Lead; token?: string; now: number; onSaved: () => void | Promise<void> }) {
  const id = useId();
  const own = parseNotices(lead.answers?.reminders);
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [pick, setPick] = useState<Notices | null>(own);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || cfg) return;
    let alive = true;
    crm<Config>(token, '/api/gisella/settings')
      .then((d) => { if (alive) { setCfg(d); setPick((p) => p ?? generalNotices(d.settings)); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'No se han podido cargar los avisos.'); });
    return () => { alive = false; };
  }, [open, cfg, token]);

  const save = async (reminders: Notices | null) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await crm(token, `/api/leads/${lead.id}`, { method: 'PATCH', body: { reminders } });
      if (!reminders && cfg) setPick(generalNotices(cfg.settings));
      await onSaved();
      setMsg(reminders ? 'Guardado para esta llamada.' : 'Vuelve a usar los avisos generales.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido guardar.'); }
    finally { setBusy(false); }
  };

  const hasMeet = !!lead.answers?.meet?.url;
  const saved = own ?? (cfg && generalNotices(cfg.settings));
  const dirty = !!pick && JSON.stringify(pick) !== JSON.stringify(saved);
  const change = (o: Partial<Notices>) => { setPick((p) => p && { ...p, ...o }); setMsg(''); };
  const none = !!pick && !pick.day && !pick.hours;
  const template = !!cfg && !!(cfg.settings.templateReminder || cfg.templates.reminder || (hasMeet && pick?.meet && (cfg.settings.templateReminderMeet || cfg.templates.reminderMeet)));

  const check = (k: 'day' | 'hours' | 'meet', label: string, note: string, disabled = false) => (
    <label className="flex items-start gap-2.5 min-h-11 py-2.5 cursor-pointer has-[:disabled]:cursor-default">
      <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--signal)]" checked={!disabled && pick![k]} disabled={disabled || busy} onChange={(e) => change({ [k]: e.target.checked })} />
      <span>{label}{note && <span className="block text-white/65">{note}</span>}</span>
    </label>
  );
  const when = (k: 'day' | 'hours', label: string) => {
    const st = noticeState({ call_at: lead.call_at!, answers: lead.answers }, k, now);
    return check(k, label, STATE[st], st !== 'pending');
  };

  return (
    <div className="mt-6 pt-5 border-t border-[var(--portal-line)]">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="pn-btn-ghost !h-11"><Bell className="w-4 h-4" aria-hidden="true" /> Avisos</button>
      {open && (
        <div id={id} className="mt-4 text-sm">
          {pick && cfg && (
            <>
              <p className="font-semibold">Qué avisos recibe</p>
              {when('day', 'El día antes')}
              {when('hours', 'Unas horas antes')}
              {check('meet', 'Con el enlace de la videollamada', hasMeet ? '' : 'Esta llamada es por teléfono, no tiene enlace.', !hasMeet)}
              {!none && (
                <label className="mt-2 grid gap-1.5">
                  <span className="font-semibold">Por dónde</span>
                  <select value={pick.by} disabled={busy} onChange={(e) => change({ by: e.target.value as Notices['by'] })} className="h-11 w-full sm:w-fit rounded-xl border border-[var(--portal-line-strong)] px-3 text-sm">
                    {NOTICE_WAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                </label>
              )}
              {!none && usesTemplate(pick.by) && (
                <p className="mt-3 text-white/65">{template
                  ? 'Si no os ha escrito en las últimas 24 horas sale la plantilla aprobada. Es de pago y retrasa 30 días poder pasar el 646 79 90 05 a tu móvil.'
                  : 'No hay plantilla de recordatorio puesta en Ajustes de Gisella: si no os ha escrito en las últimas 24 horas, saldrá por email.'}</p>
              )}
              {none && <p className="mt-2 text-white/65">No recibirá ningún aviso de esta llamada.</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" disabled={!dirty || busy} onClick={() => save(pick)} className="h-11 px-5 rounded-full portal-cta text-sm cursor-pointer disabled:opacity-40">{busy ? 'Guardando…' : 'Guardar avisos'}</button>
                {own && <button type="button" disabled={busy} onClick={() => save(null)} className="pn-btn-ghost !h-11">Usar los generales</button>}
              </div>
            </>
          )}
          {!cfg && !error && <p className="text-white/65">Cargando…</p>}
          <p role="status" className="mt-2">{msg}</p>
          {error && <p role="alert" className="mt-2 text-[var(--danger)]">{error}</p>}
        </div>
      )}
    </div>
  );
}
