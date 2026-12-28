'use client';

import { useState } from 'react';
import type { Lead } from '@/app/portal/leads/context';
import { crm } from '@/components/portal/crmApi';

/** Cada resultado deja la etapa, la nota y el próximo contacto puestos: ninguna llamada se queda sin siguiente paso. */
const OUTCOMES = [
  { label: 'Interesado', body: { action: 'interested', status: 'admission' } },
  { label: 'Se lo piensa', body: { action: 'call', status: 'followup', detail: 'se lo está pensando' } },
  { label: 'No contestó', body: { action: 'no_answer' } },
] as const;

export default function CallOutcome({ lead, token, onDone }: { lead: Lead; token?: string; onDone: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    try {
      await crm(token, `/api/leads/${lead.id}`, { method: 'PATCH', body });
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  };
  const discard = () => {
    const reason = window.prompt(`¿Por qué no le interesa a ${lead.name}? Precio, fechas, ya se apuntó a otro…`, '');
    if (reason !== null) send({ action: 'not_fit', detail: reason });
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Cómo fue la llamada con ${lead.name}`}>
        {OUTCOMES.map((o) => (
          <button key={o.label} type="button" disabled={busy} onClick={() => send(o.body)} className="pn-btn-ghost">{o.label}</button>
        ))}
        <button type="button" disabled={busy} onClick={discard} className="pn-btn-ghost">No le interesa</button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}
