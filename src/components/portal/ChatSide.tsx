'use client';

import { useState } from 'react';
import { IdCard, Mail, Phone } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import ChatAvatar from '@/components/portal/ChatAvatar';
import CallOutcome from '@/components/portal/CallOutcome';
import { crm } from '@/components/portal/crmApi';
import { leadInterest, statusOptions } from '@/components/portal/leadMeta';
import { LeadMessages } from '@/components/portal/OutboxComposer';
import { formatCallDate, formatCallTime } from '@/lib/booking';
import { needsCallLog } from '@/lib/callLog';
import { tomasFacts } from '@/lib/conversation';
import { phoneCountry, phoneFlag } from '@/lib/leadActions';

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

  const digits = (lead.phone || '').replace(/\s/g, '');
  return (
    <div className="px-6 pt-8 pb-8 grid grid-cols-[minmax(0,1fr)] gap-7 text-[15px]">
      <div className="grid justify-items-center text-center">
        <ChatAvatar name={lead.name} size={84} />
        <p className="mt-4 text-[20px] leading-tight font-semibold break-words max-w-full">{lead.name}</p>
        <p className="mt-1.5 text-[var(--portal-muted)] tabular-nums"><span aria-hidden="true">{phoneFlag(lead.phone)} </span>{lead.phone || 'Sin teléfono'}</p>
        <div className="mt-6 flex justify-center gap-6">
          {digits && <a href={`tel:${digits}`} className="ch-act"><span><Phone className="w-5 h-5" aria-hidden="true" /></span>Llamar</a>}
          {lead.email && <a href={`mailto:${lead.email}`} className="ch-act"><span><Mail className="w-5 h-5" aria-hidden="true" /></span>Email</a>}
          <button type="button" onClick={onDetail} className="ch-act"><span><IdCard className="w-5 h-5" aria-hidden="true" /></span>Ficha</button>
        </div>
      </div>

      {upcoming && <div className="rounded-2xl bg-[#0a1f44] text-[#fff] p-5"><p className="text-[#b9cbe8]">Próxima llamada</p><p className="mt-1 text-[18px] leading-snug font-semibold first-letter:uppercase">{formatCallDate(upcoming).toLowerCase()}, {formatCallTime(upcoming)}</p></div>}
      {needsCallLog(lead) && <div><p className="font-semibold mb-2.5">¿Cómo fue la llamada?</p><CallOutcome lead={lead} token={token} onDone={onChange} /></div>}

      <label className="grid gap-2"><span className="text-[var(--portal-muted)]">Etapa</span>
        <select value={status} onChange={(e) => move(e.target.value as Lead['status'])} className="h-12 w-full rounded-2xl !border-0 !bg-[var(--portal-surface-3)] px-4 text-[16px] font-semibold cursor-pointer">{statusOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        {error && <span role="alert" className="text-[var(--danger)]">{error}</span>}
      </label>

      {facts.length > 0 && <dl className="grid gap-4">{facts.map((f) => <div key={f.label}><dt className="text-[14px] text-[var(--portal-muted)]">{f.label}</dt><dd className="font-medium break-words leading-snug mt-0.5">{f.value}</dd></div>)}</dl>}
      {notes.length > 0 && <div className="rounded-2xl bg-[var(--portal-surface-3)] p-5"><p className="font-semibold">Notas</p><ul className="mt-2.5 grid gap-3">{notes.map((n, i) => { const m = n.match(/^\[([^\]]+)\]\s*(.*)$/); return <li key={i} className="break-words leading-snug">{m && <span className="block text-[13px] text-[var(--portal-muted)]">{m[1]}</span>}<span className="line-clamp-4">{m ? m[2] : n}</span></li>; })}</ul></div>}
      <LeadMessages leadId={lead.id} token={token} onSent={onChange} />
    </div>
  );
}
