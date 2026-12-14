'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

/** «Me interesa»: guarda la candidatura con un mensaje opcional. El equipo la ve en el CRM. */
export default function ApplyForm({ offerId, alreadyApplied, sharesWithCompany = false }: { offerId: string; alreadyApplied: boolean; sharesWithCompany?: boolean }) {
  const [done, setDone] = useState(alreadyApplied);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  if (done)
    return (
      <p role="status" className="flex items-center gap-2 mt-4 text-sm text-[#d4f3dc]">
        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" /> {sharesWithCompany ? 'Candidatura enviada a la empresa.' : 'Nos has dicho que te interesa. Te escribiremos.'}
      </p>
    );

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError('');
        const message = String(new FormData(e.currentTarget).get('message') || '');
        try {
          const res = await fetch(`/api/alumni/offers/${offerId}/apply`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.status === 401) window.location.reload();
          if (!res.ok) throw new Error(json.error || 'No se pudo guardar.');
          setDone(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'No se pudo guardar.');
        } finally {
          setSending(false);
        }
      }}
    >
      <label className="block text-xs text-[#c9d9f0]">
        Mensaje para el equipo (opcional)
        <textarea
          name="message"
          maxLength={2000}
          rows={3}
          className="mt-1.5 w-full rounded-xl bg-[#fff]/10 border border-[#fff]/20 p-3 text-sm text-[#fff] placeholder:text-[#fff]/40 focus:outline-none focus:border-[#7db4ff]"
          placeholder="Cuéntanos por qué encajas"
        />
      </label>
      <p className="text-xs text-[#c9d9f0]">
        {sharesWithCompany
          ? 'Al pulsar, enviamos tu nombre, tu email y este mensaje a la empresa para que pueda contactarte.'
          : 'Al pulsar, el equipo de IDESIE recibe tu nombre, tu email y este mensaje.'}
      </p>
      {error && <p role="alert" className="text-sm text-[#ffb4a8]">{error}</p>}
      <button type="submit" disabled={sending} className="btn w-full justify-center bg-[#fff] text-[#0a1f44] hover:bg-[#ffba08] disabled:opacity-70">
        {sending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Me interesa
      </button>
    </form>
  );
}
