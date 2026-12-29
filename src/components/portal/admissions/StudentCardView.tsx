'use client';

import Link from 'next/link';
import { ArrowRight, Check, Mail, MessageCircle } from 'lucide-react';
import WaButton from '@/components/portal/WaButton';
import { formatEurCents } from '@/lib/students';
import type { StudentCard } from '@/lib/studentCards';
import { cn } from '@/lib/utils';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** Un alumno de un vistazo: quién es, por dónde va y el siguiente paso con su botón. */
export default function StudentCardView({ card: c, cohort }: { card: StudentCard; cohort?: string }) {
  const mine = c.turn === 'team';
  const plan = c.plan;
  const paidCount = plan?.installments.filter((i) => i.status === 'paid').length ?? 0;
  const pay = c.app?.pay;
  return (
    <article className={cn('card-liquid p-5 flex flex-col gap-5', mine && '!border-[var(--signal)]')}>
      <header className="flex items-start gap-3">
        <span className={cn('pn-avatar shrink-0', mine && 'pn-avatar-alert')} aria-hidden="true">{initials(c.name)}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug break-words">{c.name}</h2>
          <p className="text-sm text-white/65">{c.modality === 'online' ? 'Online' : `${c.app?.program === 'mbbe' ? 'MBBE presencial' : 'Presencial'}${cohort ? `, ${cohort}` : ''}`}</p>
        </div>
        {c.app?.leadId && c.phone ? (
          <WaButton leadId={c.app.leadId} phone={c.phone} name={c.name} className="pn-btn-ghost !h-10 !min-w-10 !px-0 shrink-0"><MessageCircle className="w-4 h-4" aria-hidden="true" /></WaButton>
        ) : (
          <a href={`mailto:${c.email}`} aria-label={`Escribir a ${c.name}`} title={c.email} className="pn-btn-ghost !h-10 !min-w-10 !px-0 shrink-0"><Mail className="w-4 h-4" aria-hidden="true" /></a>
        )}
      </header>

      <ol className="flex" aria-label="Su camino">
        {c.steps.map((s, i) => (
          <li key={s.label} className="flex-1 min-w-0">
            <span className="flex items-center" aria-hidden="true">
              <span className={cn('h-0.5 flex-1', i === 0 ? 'bg-transparent' : s.state === 'todo' ? 'bg-[var(--portal-line-strong)]' : 'bg-[var(--signal)]')} />
              <span className={cn('w-6 h-6 rounded-full grid place-items-center border-2 shrink-0', s.state === 'done' ? 'bg-[var(--signal)] border-[var(--signal)] text-[var(--signal-ink)]' : s.state === 'now' ? 'border-[var(--signal)]' : 'border-[var(--portal-line-strong)]')}>
                {s.state === 'done' ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : s.state === 'now' ? <span className="w-2 h-2 rounded-full bg-[var(--signal)]" /> : null}
              </span>
              <span className={cn('h-0.5 flex-1', i === c.steps.length - 1 ? 'bg-transparent' : s.state === 'done' ? 'bg-[var(--signal)]' : 'bg-[var(--portal-line-strong)]')} />
            </span>
            <span className={cn('block mt-1.5 text-center text-xs', s.state === 'now' ? 'font-semibold' : 'text-white/65')}>
              {s.label}<span className="sr-only">{s.state === 'done' ? ', hecho' : s.state === 'now' ? ', en curso' : ', pendiente'}</span>
            </span>
          </li>
        ))}
      </ol>

      {plan ? (
        <div>
          <p className="text-sm text-white/65"><span className="font-semibold text-white tabular-nums">{paidCount} de {plan.installments.length}</span> pagos hechos</p>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {plan.installments.map((i) => <span key={i.position} className={cn('h-2 flex-1 rounded-full', i.status === 'paid' ? 'bg-[var(--signal)]' : i.status === 'claimed' ? 'bg-[var(--signal)]/40' : 'bg-[var(--portal-surface-3)]')} />)}
          </div>
        </div>
      ) : pay && pay.total > 0 ? (
        <div>
          <p className="text-sm text-white/65"><span className="font-semibold text-white tabular-nums">{formatEurCents(pay.paid)}</span> de {formatEurCents(pay.total)}</p>
          <div className="mt-2 h-2 rounded-full bg-[var(--portal-surface-3)] overflow-hidden" aria-hidden="true"><div className="h-full bg-[var(--signal)]" style={{ width: `${Math.min(100, (pay.paid / pay.total) * 100)}%` }} /></div>
        </div>
      ) : null}

      <footer className="mt-auto flex items-center justify-between gap-3">
        <p className={cn('text-sm', mine ? 'font-semibold' : 'text-white/65')}>{c.next}</p>
        <Link href={c.href} scroll={false} className={cn('shrink-0', mine ? 'inline-flex items-center gap-1.5 h-10 px-4 rounded-full portal-cta text-sm' : 'pn-btn-ghost !h-10')}>
          {c.cta}{mine && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
        </Link>
      </footer>
    </article>
  );
}
