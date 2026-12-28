'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { formatEur } from '@/lib/shop';
import { CONTACT } from '@/lib/bim';

export interface PlanViewData {
  token: string; firstName: string; program: string; status: 'active' | 'completed' | 'cancelled'; access: 'not_started' | 'open' | 'closed';
  totalCents: number; paidCents: number;
  rows: { position: number; amountCents: number; due: string; state: 'paid' | 'review' | 'late' | 'next' | 'later' }[];
  next: { position: number; amountCents: number; due: string; state: 'review' | 'late' | 'next'; payUrl: string; canClaim: boolean } | null;
}

const STATE: Record<PlanViewData['rows'][number]['state'], string> = { paid: 'Pagada', review: 'En revisión', late: 'Sin pagar', next: 'La siguiente', later: 'Pendiente' };

/** Lo que ve el alumno: cuánto toca pagar ahora, un botón y el calendario completo. */
export default function PlanView({ plan }: { plan: PlanViewData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { next } = plan;
  const single = plan.rows.length === 1;

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/public/installments/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: plan.token }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar. Inténtalo de nuevo.');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="font-kinetic font-bold text-3xl md:text-4xl leading-tight">Hola, {plan.firstName}</h1>
      <p className="mt-2 text-[#0a1f44]/75">{plan.program}</p>

      <section aria-labelledby="ahora" className="mt-8 rounded-3xl bg-[#fff] p-6 md:p-8">
        {plan.status === 'cancelled' ? (
          <><h2 id="ahora" className="font-kinetic font-bold text-2xl">Este plan está cancelado</h2><p className="mt-2 text-[#0a1f44]/75">Si crees que es un error, escríbenos.</p></>
        ) : !next ? (
          <><h2 id="ahora" className="font-kinetic font-bold text-2xl flex items-center gap-3"><Check className="w-7 h-7 text-[#0063e6]" aria-hidden="true" />Ya está todo pagado</h2><p className="mt-2 text-[#0a1f44]/75">No te queda nada pendiente. Gracias.</p></>
        ) : (
          <>
            <h2 id="ahora" className="font-semibold">{single ? 'Pago pendiente' : `Cuota ${next.position} de ${plan.rows.length}`}</h2>
            <p className="font-kinetic font-bold text-5xl mt-2 tabular-nums">{formatEur(next.amountCents)}</p>
            <p className={next.state === 'late' ? 'mt-2 font-semibold text-[#b3261e]' : 'mt-2 text-[#0a1f44]/75'}>{next.state === 'late' ? `Venció el ${next.due}` : `Vence el ${next.due}`}</p>
            {plan.access === 'closed' && <p className="mt-4 rounded-xl bg-[#e9f0fc] px-4 py-3 text-sm leading-relaxed">Tu acceso al curso está en pausa. Tus notas y tu progreso están guardados, y lo reabrimos cuando te pongas al día.</p>}
            {plan.access === 'not_started' && next.position === 1 && next.state !== 'review' && <p className="mt-4 rounded-xl bg-[#e9f0fc] px-4 py-3 text-sm leading-relaxed">Cuando recibamos este pago te damos acceso al curso.</p>}
            {next.state === 'review' ? (
              <p role="status" className="mt-5 rounded-xl bg-[#e9f0fc] px-4 py-3 text-sm leading-relaxed">Estamos comprobando tu pago. Te escribiremos por correo cuando esté confirmado.</p>
            ) : (
              <>
                <a href={next.payUrl} className="btn btn-blue w-full justify-center !px-6 mt-6">Pagar {formatEur(next.amountCents)}<ArrowRight className="w-5 h-5" aria-hidden="true" /></a>
                <p className="mt-3 text-sm text-[#0a1f44]/70">Pagas en Flywire, nuestra pasarela de pago segura.</p>
                {next.canClaim && (
                  <button type="button" onClick={claim} disabled={busy} className="mt-3 min-h-11 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 cursor-pointer disabled:opacity-60">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Ya he pagado
                  </button>
                )}
              </>
            )}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#b3261e]">{error}</p>}
          </>
        )}
      </section>

      {!single && (
        <section aria-labelledby="calendario" className="mt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="calendario" className="font-kinetic font-bold text-xl">Tus cuotas</h2>
            <p className="text-sm text-[#0a1f44]/75 tabular-nums">{formatEur(plan.paidCents)} de {formatEur(plan.totalCents)}</p>
          </div>
          <ol className="mt-3 divide-y divide-[#c9d9f0] border-y border-[#c9d9f0]">
            {plan.rows.map((r) => (
              <li key={r.position} className="py-3 grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-3">
                <span className="text-sm text-[#0a1f44]/65 tabular-nums">{r.position}</span>
                <span className="min-w-0"><span className="block">{r.due}</span><span className={r.state === 'late' ? 'block text-sm font-semibold text-[#b3261e]' : r.state === 'paid' || r.state === 'next' ? 'block text-sm font-semibold text-[#0052cc]' : 'block text-sm text-[#0a1f44]/65'}>{STATE[r.state]}</span></span>
                <span className="font-semibold tabular-nums">{formatEur(r.amountCents)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-8 text-sm text-[#0a1f44]/75">¿Tienes algún problema para pagar? Escríbenos a <a className="underline font-semibold" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> y lo vemos contigo.</p>
    </div>
  );
}
