'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Video } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';

type Status = { configured: boolean; connection: { email: string; connectedAt: string; lastError: string | null } | null };

/** Conectar la cuenta de Google con la que se crean las llamadas con enlace de Meet. */
export default function GoogleMeetCard({ token }: { token: string }) {
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => crm<Status>(token, '/api/google/status').then(setS).catch(() => setS({ configured: false, connection: null })), [token]);
  useEffect(() => {
    load();
    const q = new URLSearchParams(window.location.search);
    const g = q.get('google');
    if (g) {
      setMsg(g === 'ok' ? { ok: true, text: 'Cuenta de Google conectada. Las próximas llamadas tendrán enlace de Meet.' } : g === 'cancelado' ? { ok: false, text: 'Has cancelado la conexión con Google.' } : { ok: false, text: q.get('motivo') || 'No se pudo conectar con Google.' });
      q.delete('google');
      q.delete('motivo');
      window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`);
    }
  }, [load]);

  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { url } = await crm<{ url: string }>(token, '/api/google/connect', { method: 'POST', body: {} });
      window.location.assign(url);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo conectar' });
      setBusy(false);
    }
  };
  const disconnect = async () => {
    if (!window.confirm('¿Desconectar Google? Las nuevas llamadas no tendrán enlace de Meet.')) return;
    setBusy(true);
    await crm(token, '/api/google/status', { method: 'DELETE' }).catch(() => null);
    await load();
    setBusy(false);
  };

  return (
    <section className="card-liquid rounded-3xl p-4 md:p-6 pn-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Video className="w-4 h-4 mt-0.5 text-[var(--signal)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="pn-title">Google Meet</h2>
            <p className="text-sm text-white/55 mt-1">
              {!s
                ? 'Comprobando…'
                : s.connection
                  ? `Conectado con ${s.connection.email}. Cada llamada reservada crea su evento en ese Calendar con enlace de Meet, y el enlace le llega a la persona, a Tomás y al Telegram.`
                  : 'Conecta la cuenta de Google de admisiones y cada llamada reservada (web o Tomás) tendrá su enlace de Meet.'}
            </p>
            {s?.connection?.lastError && <p className="text-xs text-[#dc4b34] mt-1">Último error con Google: {s.connection.lastError}</p>}
            {s && !s.configured && <p className="text-xs text-white/45 mt-1">Falta la configuración de Google en Vercel (GOOGLE_OAUTH_CLIENT_ID y GOOGLE_OAUTH_CLIENT_SECRET).</p>}
          </div>
        </div>
        {s && (s.connection ? (
          <button type="button" onClick={disconnect} disabled={busy} className="pn-btn-ghost">Desconectar</button>
        ) : (
          <button type="button" onClick={connect} disabled={busy || !s.configured} className="inline-flex items-center justify-center gap-2 min-h-10 px-4 rounded-full text-sm font-semibold bg-[var(--signal)] text-[var(--signal-ink)] hover:brightness-110 transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed">
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Conectar Google
          </button>
        ))}
      </div>
      {msg && <p role="status" className={`text-sm mt-3 ${msg.ok ? 'text-[var(--signal)]' : 'text-[#dc4b34]'}`}>{msg.text}</p>}
    </section>
  );
}
