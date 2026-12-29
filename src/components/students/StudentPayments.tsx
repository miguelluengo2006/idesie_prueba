'use client';

import { ArrowUpRight, Check } from 'lucide-react';
import { PAYMENT_STATUS_LABEL, formatEurCents, paymentsSummary, type StudentPayment } from '@/lib/students';
import { PlanCard, type PlanInfo } from './StudentExtras';
import { FilePicker, StatusPill, dateLabel, post, useUpload } from './StudentUpload';

/** «Pagos»: lo que toca pagar, lo pagado y cómo hacerlo. */
export default function StudentPayments(p: { program: string; accepted: boolean; online: boolean; payments: StudentPayment[]; plan: PlanInfo | null; transferDetails: string; today: string }) {
  const { busyId, progress, errors, upload } = useUpload();
  const pay = paymentsSummary(p.payments, p.today);
  const livePayments = p.payments.filter((x) => x.status !== 'cancelled');

  return (
    <section aria-labelledby="pagos" className="grid gap-6">
      <div>
        <p className="text-xs font-semibold tracking-[0.22em] uppercase text-[#0063e6]">{p.program}</p>
        <h1 id="pagos" className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44] mt-3">Mis pagos</h1>
        {pay.totalCents > 0 && <p className="text-[#0d1522]/70 mt-2 tabular-nums">Pagado {formatEurCents(pay.paidCents)} de {formatEurCents(pay.totalCents)}</p>}
      </div>
      {p.plan && <PlanCard plan={p.plan} />}
      {p.plan && livePayments.length === 0 ? null : livePayments.length === 0 ? (
        <p className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-6 text-[#0d1522]/70">{p.accepted ? 'Todavía no tienes ningún pago. Admisiones te avisará por email cuando lo prepare.' : <>Cuando admisiones acepte tu solicitud, verás aquí {p.online ? 'tus cuotas y el botón para pagarlas' : 'los pagos para reservar tu plaza'}.</>}</p>
      ) : (
        <>
          <ul className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 divide-y divide-[#0a1f44]/[0.07] overflow-hidden">
            {livePayments.map((x) => {
              const key = `pay-${x.id}`;
              const overdue = x.status === 'pending' && x.due_date && x.due_date < p.today;
              return (
                <li key={x.id} className="p-4 sm:p-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[#0a1f44]">{x.concept}</p>
                      <StatusPill tone={x.status === 'paid' ? 'ok' : overdue ? 'warn' : x.status === 'receipt_uploaded' ? 'wait' : 'muted'}>
                        {x.status === 'paid' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        {overdue ? 'Vencido' : PAYMENT_STATUS_LABEL[x.status]}
                      </StatusPill>
                    </div>
                    <p className="text-sm text-[#0d1522]/65 mt-1 tabular-nums">
                      <span className="font-kinetic font-bold text-lg text-[#0a1f44] mr-2">{formatEurCents(x.amount_cents)}</span>
                      {x.status === 'paid' && x.paid_at ? `Pagado el ${dateLabel(x.paid_at)}` : x.due_date ? `Antes del ${dateLabel(x.due_date)}` : ''}
                    </p>
                    <p className="text-xs text-[#0d1522]/65 mt-1">
                      Referencia: <span className="font-mono">{x.reference}</span>
                    </p>
                    {x.status === 'receipt_uploaded' && <p className="text-sm text-[#0d1522]/70 mt-2">Hemos recibido tu justificante. Lo confirmamos en cuanto llegue la transferencia.</p>}
                    {errors[key] && (
                      <p role="alert" className="mt-2 text-sm text-[#b42318]">
                        {errors[key]}
                      </p>
                    )}
                  </div>
                  {(x.status === 'pending' || x.status === 'receipt_uploaded') && (
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      {x.status === 'pending' && (
                        <a href={`/api/students/payments/${x.id}/flywire`} className="inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-4 text-sm font-semibold bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] transition-colors">
                          Pagar con Flywire <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                        </a>
                      )}
                      <FilePicker
                        label={x.status === 'receipt_uploaded' ? 'Cambiar justificante' : 'Subir justificante'}
                        variant="ghost"
                        busy={busyId === key}
                        progress={progress}
                        onFile={(f) => upload(key, f, 'receipt', (path) => post(`/api/students/payments/${x.id}/receipt`, { path, fileName: f.name }))}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5">
              <p className="font-semibold text-[#0a1f44]">Con Flywire</p>
              <p className="text-sm text-[#0d1522]/70 mt-1">Tarjeta o transferencia desde tu país y en tu moneda. El pago se marca solo cuando Flywire nos lo confirma.</p>
            </div>
            <div className="rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5">
              <p className="font-semibold text-[#0a1f44]">Por transferencia bancaria</p>
              {p.transferDetails ? (
                <p className="text-sm text-[#0d1522]/80 mt-1 whitespace-pre-line">{p.transferDetails}</p>
              ) : (
                <p className="text-sm text-[#0d1522]/70 mt-1">Pide los datos bancarios a admisiones.</p>
              )}
              <p className="text-sm text-[#0d1522]/70 mt-2">Pon la referencia del pago en el concepto y sube aquí el justificante.</p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
