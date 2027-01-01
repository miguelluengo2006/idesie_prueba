'use client';

import { useState } from 'react';
import { CalendarCheck, IdCard } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import CallOutcome from '@/components/portal/CallOutcome';
import { crm } from '@/components/portal/crmApi';
import { leadInterest, statusOptions } from '@/components/portal/leadMeta';
import { LeadMessages } from '@/components/portal/OutboxComposer';
import { formatCallDate, formatCallTime } from '@/lib/booking';
import { needsCallLog } from '@/lib/callLog';
import { tomasFacts } from '@/lib/conversation';
import { phoneCountry } from '@/lib/leadActions';

/** Lo que hace falta saber y hacer con la persona sin salir del chat. El resto está en su ficha. */
export default function ChatSide({ lead, token, onChange, onDetail }: { lead: Lead; token?: string; onChange: () => void | Promise<void>; onDetail: () => void }) {
  const [error, setError] = useState('');
  const [status, setStatus] = useState(lead.status);
  const [seen, setSeen] = useState(lead.status);
  if (seen !== lead.status) { setSeen(lead.status); setStatus(lead.status); }
  const upcoming = lead.call_at && Date.parse(lead.call_at) > Date.now() ? lead.call_at : null;
  const interest = leadInterest(lead);
  const country = phoneCountry(lead.phone)?.name;
  const facts = [...(interest ? [{ label: 'Le interesa', value: interest }] : []), ...tomasFacts(lead), ...(country && !lead.answers?.setter?.pais ? [{ label: 'País', value: country }] : []), ...(lead.email ? [{ label: 'Email', value: lead.email }] : [])];
  const notes = (lead.notes || '').trim().split('\n').filter(Boolean).slice(-3).reverse();

  const move = async (next: Lead['status']) => {
    const prev = status;
    setStatus(next);
    setError('');
    try { await crm(token, `/api/leads/${lead.id}`, { method: 'PATCH', body: { status: next } }); await onChange(); }
    catch (e) { setStatus(prev); setError(e instanceof Error ? e.message : 'No se ha podido guardar.'); }
  };

  return (
    <div className="p-5 grid grid-cols-[minmax(0,1fr)] gap-6 text-sm">
      <label className="grid gap-1.5"><span className="font-semibold">Etapa</span>
        <select value={status} onChange={(e) => move(e.target.value as Lead['status'])} className="h-11 w-full rounded-xl border border-[var(--portal-line-strong)] px-3 cursor-pointer">{statusOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        {error && <span role="alert" className="text-[var(--danger)]">{error}</span>}
      </label>
      {upcoming && <p className="flex gap-2 font-semibold text-[var(--signal)]"><CalendarCheck className="w-5 h-5 shrink-0" aria-hidden="true" /><span>Llamada el {formatCallDate(upcoming).toLowerCase()} a las {formatCallTime(upcoming)}</span></p>}
      {needsCallLog(lead) && <div><p className="font-semibold mb-2">¿Cómo fue la llamada?</p><CallOutcome lead={lead} token={token} onDone={onChange} /></div>}
      {facts.length > 0 && <dl className="grid gap-3">{facts.map((f) => <div key={f.label}><dt className="text-white/65">{f.label}</dt><dd className="font-medium break-words">{f.value}</dd></div>)}</dl>}
      {notes.length > 0 && <div><p className="font-semibold">Últimas notas</p><ul className="mt-2 grid gap-2 text-white/75">{notes.map((n, i) => <li key={i} className="break-words line-clamp-4">{n}</li>)}</ul></div>}
      <div className="grid gap-3 pt-5 border-t border-[var(--portal-line)]">
        <LeadMessages leadId={lead.id} token={token} onSent={onChange} />
        <button type="button" onClick={onDetail} className="pn-btn-ghost !h-11 w-fit"><IdCard className="w-4 h-4" aria-hidden="true" /> Abrir su ficha</button>
      </div>
    </div>
  );
}
