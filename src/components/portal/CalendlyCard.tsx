'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';

export type CalendlyStatus =
  | { configured: false }
  | { configured: true; name: string | null; eventName: string | null; url: string | null; lastSyncAt: string | null; error: string | null };

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return 'hace un momento';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `hace ${h} h` : new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' });
};

/** Calendly: la cuenta conectada, cuándo se copiaron las reservas por última vez y un botón para hacerlo ya. */
export default function CalendlyCard({ token, onStatus }: { token: string; onStatus?: (s: CalendlyStatus) => void }) {
  const [s, setS] = useState<CalendlyStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(
    () =>
      crm<CalendlyStatus>(token, '/api/portal/calendly')
        .then((r) => {
          setS(r);
          onStatus?.(r);
        })
        .catch(() => setS({ configured: false })),
    [token, onStatus]
  );
  useEffect(() => {
    load();
  }, [load]);

  const sync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await crm<{ ok: boolean; checked: number; changed: number; error?: string; status: CalendlyStatus }>(token, '/api/portal/calendly', { method: 'POST', body: {} });
      setS(r.status);
      setMsg(
        r.ok
          ? { ok: true, text: r.changed ? `Hecho: ${r.changed} ${r.changed === 1 ? 'cambio copiado' : 'cambios copiados'} al CRM.` : `Todo al día: ${r.checked} ${r.checked === 1 ? 'reserva revisada' : 'reservas revisadas'}.` }
          : { ok: false, text: r.error || 'No se pudo sincronizar.' }
      );
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo sincronizar.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card-liquid rounded-3xl p-4 md:p-6 pn-in">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <CalendarDays className="w-4 h-4 mt-0.5 text-[var(--signal)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="pn-title">Calendly</h2>
            {!s ? (
              <p className="text-sm text-white/55 mt-1">Comprobando…</p>
            ) : !s.configured ? (
              <p className="text-sm text-white/55 mt-1 max-w-prose">
                Sin conectar: la web sigue usando el calendario propio de abajo. Para pasar a Calendly, crea un token personal en Calendly
                (Integraciones → API y webhooks) y guárdalo en Vercel como <code className="text-white/80">CALENDLY_TOKEN</code>.
              </p>
            ) : (
              <>
                <p className="text-sm text-white/70 mt-1 max-w-prose">
                  {s.name ? `Conectado con la cuenta de ${s.name}` : 'Conectado'}
                  {s.eventName ? `, evento «${s.eventName}»` : ''}. Las llamadas se reservan en Calendly y entran aquí solas: al momento si reservan en la web, y en menos de 5 minutos si lo hacen desde el enlace de Calendly o cambian la hora desde su email.
                </p>
                <p className="text-xs text-white/45 mt-1.5">
                  {s.lastSyncAt ? `Última revisión ${ago(s.lastSyncAt)}.` : 'Aún no se ha revisado ninguna vez.'} El horario, los días libres y la videollamada se cambian en Calendly.
                </p>
                {s.error && <p className="text-xs text-[#dc4b34] mt-1">Último error con Calendly: {s.error}</p>}
              </>
            )}
          </div>
        </div>
        {s?.configured && (
          <div className="flex flex-wrap gap-2">
            <a href="https://calendly.com/app/availability/schedules" target="_blank" rel="noopener noreferrer" className="pn-btn-ghost inline-flex items-center gap-1.5">
              Abrir Calendly <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={sync}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 min-h-10 px-4 rounded-full text-sm font-semibold bg-[var(--signal)] text-[var(--signal-ink)] hover:brightness-110 transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />} Revisar ahora
            </button>
          </div>
        )}
      </div>
      {msg && (
        <p role="status" className={`text-sm mt-3 ${msg.ok ? 'text-[var(--signal)]' : 'text-[#dc4b34]'}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
