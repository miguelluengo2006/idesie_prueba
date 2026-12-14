'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import type { OfferStatus } from '@/lib/jobBoard';

type Data = {
  offer: { title: string; company: string; status: OfferStatus; createdAt: string; publishedAt: string | null; expiresAt: string | null; anonymous: boolean };
  applications: { name: string; email: string; kind: string; program: string; message: string; createdAt: string }[];
};

const KEY = 'idesie-seguimiento-oferta';
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/**
 * Seguimiento de una oferta enviada por una empresa. El token llega en el fragmento (#t=…) del enlace del email:
 * se quita de la barra al instante y se guarda solo en esta pestaña para poder recargar.
 */
export default function CompanyOfferTracking() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const call = useCallback(async (t: string, action?: 'close') => {
    const res = await fetch('/api/public/job-offers/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t, action }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'No hemos podido cargar tu oferta.');
    setData(json);
  }, []);

  useEffect(() => {
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('t');
    if (fromHash) {
      window.history.replaceState(null, '', window.location.pathname);
      try { sessionStorage.setItem(KEY, fromHash); } catch { /* sin almacenamiento: vale igual */ }
    }
    let t = fromHash;
    if (!t) try { t = sessionStorage.getItem(KEY); } catch { t = null; }
    if (!t) {
      setError('Abre esta página desde el enlace del email que te enviamos al recibir tu oferta.');
      return;
    }
    setToken(t);
    call(t).catch((e) => setError(e.message));
  }, [call]);

  if (error)
    return (
      <div className="mt-4">
        <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44]">Seguimiento de tu oferta</h1>
        <p className="text-[#0d1522]/75 mt-4">{error}</p>
        <p className="text-[#0d1522]/75 mt-2">
          ¿No lo encuentras? Escríbenos a <a href="mailto:info@idesie.com" className="link-inline">info@idesie.com</a> o{' '}
          <Link href="/empresas/publicar-oferta" className="link-inline">envía una oferta nueva</Link>.
        </p>
      </div>
    );
  if (!data)
    return (
      <p role="status" className="flex items-center gap-3 mt-6 text-[#0d1522]/70">
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Cargando tu oferta…
      </p>
    );

  const { offer: o, applications } = data;
  const steps = [
    { label: 'Recibida', date: fmt(o.createdAt), done: true },
    { label: o.status === 'rejected' ? 'No publicada' : 'Publicada', date: fmt(o.publishedAt), done: !!o.publishedAt || o.status === 'rejected' },
    { label: 'Cerrada', date: '', done: o.status === 'closed' },
  ];
  const statusText: Record<OfferStatus, string> = {
    pending: 'Nuestro equipo está revisando tu oferta. Te avisaremos por email cuando esté publicada.',
    draft: 'Nuestro equipo está preparando tu oferta para publicarla.',
    published: `Tu oferta está publicada en la bolsa de empleo${o.expiresAt ? ` hasta el ${fmt(o.expiresAt)}` : ''}. Cada candidatura te llega también por email.`,
    closed: 'Tu oferta está cerrada: ya no la ven los alumnos.',
    rejected: 'Esta oferta no se ha publicado. Escríbenos a info@idesie.com si quieres más información.',
  };

  return (
    <div className="mt-4">
      <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44] leading-tight">{o.title}</h1>
      <p className="text-[#0d1522]/65 mt-2">{o.company}{o.anonymous ? ' · publicada como empresa confidencial' : ''}</p>

      <ol className="mt-8 grid grid-cols-3 gap-2">
        {steps.map((s) => (
          <li key={s.label} className={`rounded-2xl p-4 ${s.done ? 'bg-[#0a1f44] text-[#fff]' : 'bg-[#fff] text-[#0d1522]/50'}`}>
            <span className={`w-7 h-7 rounded-full grid place-items-center ${s.done ? 'bg-[#ffba08] text-[#0a1f44]' : 'bg-[#e9f0fc]'}`} aria-hidden="true">
              {s.done ? <Check className="w-4 h-4" /> : null}
            </span>
            <p className="font-semibold mt-3">{s.label}</p>
            {s.date && <p className="text-xs opacity-75 mt-0.5">{s.date}</p>}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-[#0d1522]/80">{statusText[o.status]}</p>

      <section className="mt-10 rounded-3xl bg-[#fff] p-6 md:p-8">
        <h2 className="font-kinetic font-bold text-xl text-[#0a1f44]">
          Candidaturas <span className="text-[#0063e6]">{applications.length}</span>
        </h2>
        {applications.length === 0 ? (
          <p className="text-sm text-[#0d1522]/65 mt-3">Todavía no hay candidaturas. Te llegarán por email en cuanto alguien se interese.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {applications.map((a) => (
              <li key={a.email + a.createdAt} className="rounded-2xl bg-[#eef3fc] p-4 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    <b className="text-[#0a1f44]">{a.name || a.email}</b> · <a href={`mailto:${a.email}`} className="link-inline">{a.email}</a>
                  </span>
                  <span className="text-xs text-[#0d1522]/55">{a.kind === 'alumno' ? 'Alumno' : 'Alumni'}{a.program ? ` · ${a.program}` : ''} · {fmt(a.createdAt)}</span>
                </div>
                {a.message && <p className="text-[#0d1522]/75 mt-2 whitespace-pre-line">{a.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(o.status === 'pending' || o.status === 'published' || o.status === 'draft') && (
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-[#0a1f44]/12 p-6">
          <p className="text-sm text-[#0d1522]/75">¿Has cubierto el puesto? Cierra la oferta y dejará de verse en la bolsa.</p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!token || !window.confirm('¿Cerrar la oferta? Los alumnos dejarán de verla.')) return;
              setBusy(true);
              try { await call(token, 'close'); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cerrar.'); }
              setBusy(false);
            }}
            className="btn justify-center bg-[#0a1f44] text-[#fff] hover:bg-[#0063e6] min-h-11 px-6 shrink-0 disabled:opacity-70"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Cerrar la oferta
          </button>
        </div>
      )}
    </div>
  );
}
