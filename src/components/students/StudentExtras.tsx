import Link from 'next/link';
import { ArrowUpRight, CalendarClock, GraduationCap, Video } from 'lucide-react';
import { BOOKING_TZ, formatDateIn, formatTimeIn } from '@/lib/booking';
import { CAMPUS_URL } from '@/lib/students';
import { formatEur } from '@/lib/shop';

export interface CallInfo { at: string; tz: string | null; meetUrl: string | null; manageUrl: string }
export interface PlanInfo {
  url: string; status: 'active' | 'completed' | 'cancelled'; access: 'not_started' | 'open' | 'closed';
  count: number; paidCount: number; paidCents: number; totalCents: number;
  next: { position: number; amountCents: number; due: string; state: 'review' | 'late' | 'next'; payUrl: string } | null;
}

const card = 'rounded-2xl bg-[#fff] ring-1 ring-[#0a1f44]/10 p-5 sm:p-6';
const primary = 'inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-5 text-sm font-semibold bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] transition-colors';
const quiet = 'inline-flex items-center min-h-11 text-sm font-semibold text-[#0052cc] underline underline-offset-4';

/** La llamada con admisiones que ya tiene reservada. */
export function CallCard({ call }: { call: CallInfo }) {
  const tz = call.tz || BOOKING_TZ;
  return (
    <section aria-labelledby="llamada" className={`${card} grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center`}>
      <div className="flex gap-4">
        <CalendarClock className="w-6 h-6 mt-0.5 shrink-0 text-[#0063e6]" aria-hidden="true" />
        <div>
          <h2 id="llamada" className="font-semibold text-[#0a1f44]">Tu llamada con admisiones</h2>
          <p className="mt-1 text-lg font-semibold text-[#0a1f44]">{formatDateIn(call.at, tz)}, a las {formatTimeIn(call.at, tz)}</p>
          <p className="mt-1 text-sm text-[#0d1522]/70">{tz === BOOKING_TZ ? 'Hora de Madrid.' : `Tu hora (en Madrid, ${formatTimeIn(call.at, BOOKING_TZ)}).`} {call.meetUrl ? 'Es por videollamada.' : 'Te llamamos a tu teléfono.'}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        {call.meetUrl && <a href={call.meetUrl} target="_blank" rel="noreferrer" className={primary}><Video className="w-4 h-4" aria-hidden="true" />Entrar</a>}
        <Link href={call.manageUrl} className={quiet}>Cambiar la hora</Link>
      </div>
    </section>
  );
}

/** Las cuotas del pago a plazos: cuánto toca ahora y un botón. El detalle está en su página. */
export function PlanCard({ plan }: { plan: PlanInfo }) {
  const { next } = plan;
  return (
    <div className={`${card} grid gap-5`}>
      {next ? (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-semibold text-[#0a1f44]">{plan.count === 1 ? 'Pago pendiente' : `Cuota ${next.position} de ${plan.count}`}</p>
            <p className="font-kinetic font-bold text-3xl text-[#0a1f44] tabular-nums mt-1">{formatEur(next.amountCents)}</p>
            <p className={`text-sm mt-1 ${next.state === 'late' ? 'font-semibold text-[#b42318]' : 'text-[#0d1522]/70'}`}>{next.state === 'review' ? 'Estamos comprobando tu pago.' : next.state === 'late' ? `Venció el ${next.due}` : `Vence el ${next.due}`}</p>
          </div>
          {next.state !== 'review' && <a href={next.payUrl} className={primary}>Pagar {formatEur(next.amountCents)} <ArrowUpRight className="w-4 h-4" aria-hidden="true" /></a>}
        </div>
      ) : <p className="font-semibold text-[#0a1f44]">Ya está todo pagado. Gracias.</p>}
      <div>
        <div className="h-2 rounded-full bg-[#0a1f44]/10 overflow-hidden" role="img" aria-label={`Pagado ${formatEur(plan.paidCents)} de ${formatEur(plan.totalCents)}`}>
          <div className="h-full bg-[#0063e6]" style={{ width: `${plan.totalCents ? (plan.paidCents / plan.totalCents) * 100 : 0}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-sm text-[#0d1522]/70 tabular-nums">Pagado {formatEur(plan.paidCents)} de {formatEur(plan.totalCents)}</p>
          <Link href={plan.url} className={quiet}>{plan.count === 1 ? 'Ver el detalle' : 'Ver todas las cuotas'}</Link>
        </div>
      </div>
    </div>
  );
}

/** Entrada al campus cuando ya tiene acceso; si está en pausa por un pago, se explica. */
export function CampusCard({ access }: { access: 'open' | 'closed' }) {
  return (
    <section aria-labelledby="campus" className="rounded-2xl bg-[#0a1f44] text-[#fff] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex gap-4">
        <GraduationCap className="w-6 h-6 mt-0.5 shrink-0 text-[#7db4ff]" aria-hidden="true" />
        <div>
          <h2 id="campus" className="font-semibold">{access === 'open' ? 'Ya puedes entrar en tus clases' : 'Tu acceso al curso está en pausa'}</h2>
          <p className="text-sm text-[#c9d9f0] mt-1">{access === 'open' ? 'Tus clases, materiales y entregas están en el Campus Virtual.' : 'Tus notas y tu progreso están guardados. Lo reabrimos cuando te pongas al día con el pago.'}</p>
        </div>
      </div>
      {access === 'open' && <a href={CAMPUS_URL} target="_blank" rel="noreferrer" className="btn btn-cta justify-center min-h-[52px] shrink-0">Entrar en el campus <ArrowUpRight className="w-4 h-4" aria-hidden="true" /></a>}
    </section>
  );
}
