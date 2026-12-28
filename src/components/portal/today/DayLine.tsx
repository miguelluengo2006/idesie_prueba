'use client';

import { useEffect, useRef } from 'react';
import type { Lead } from '@/app/portal/leads/context';
import Avatar from '@/components/portal/Avatar';
import { untilLabel } from '@/components/portal/ui';
import { formatCallTime } from '@/lib/booking';
import { needsCallLog } from '@/lib/callLog';
import { hourSpan, lanes, madridHours } from '@/lib/dayLine';
import { cn } from '@/lib/utils';

const LANE = 104;

/** El día en una línea: cada llamada en su hora y una marca de «ahora». En el móvil se desliza y arranca en la hora actual. */
export default function DayLine({ calls, now, onOpen }: { calls: Lead[]; now: number; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const at = calls.map((l) => madridHours(l.call_at!));
  const cur = madridHours(now);
  const { from, to } = hourSpan(at);
  const { lane, count } = lanes(at, 1.35);
  const pos = (h: number) => `${((h - from) / (to - from)) * 100}%`;
  const inside = cur >= from && cur <= to;

  useEffect(() => {
    const el = box.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const target = Math.min(Math.max((cur - from) / (to - from), 0), 1) * el.scrollWidth;
    el.scrollLeft = target - el.clientWidth / 3;
    // Solo al abrir: después manda quien desliza
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={box} className="card-liquid overflow-x-auto" tabIndex={0} role="region" aria-label="Llamadas de hoy por horas">
      <div className="relative min-w-[980px] mx-16" style={{ height: count * LANE + 78 }}>
        <div className="absolute inset-x-0 bottom-11 h-0.5 bg-[var(--portal-line-strong)]" aria-hidden="true" />
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => (
          <span key={h} aria-hidden="true" className="absolute bottom-4 -translate-x-1/2 text-xs text-white/65 tabular-nums" style={{ left: pos(h) }}>{h}:00</span>
        ))}
        {inside && (
          <div aria-hidden="true" className="absolute top-3 bottom-9 -translate-x-1/2 flex flex-col items-center" style={{ left: pos(cur) }}>
            <span className="text-xs font-semibold text-[var(--signal)]">Ahora</span>
            <span className="mt-1 flex-1 w-0.5 bg-[var(--signal)]" />
          </div>
        )}
        {calls.map((l, i) => {
          const past = Date.parse(l.call_at!) + 30 * 60000 < now;
          const state = past ? (needsCallLog(l, now) ? 'Sin apuntar' : 'Hecha') : untilLabel(l.call_at!, now);
          return (
            <div key={l.id} className="absolute -translate-x-1/2 flex flex-col items-center" style={{ left: pos(at[i]), bottom: 39, height: (lane[i] + 1) * LANE }}>
              <button type="button" onClick={() => onOpen(l.id)} className="relative z-10 w-[124px] rounded-xl bg-[var(--portal-surface)] flex flex-col items-center text-center cursor-pointer hover:text-[var(--signal)]" aria-label={`${formatCallTime(l.call_at!)}, ${l.name}, ${state}`}>
                <Avatar name={l.name} on={!past} size={40} />
                <span className="mt-1 w-full truncate text-sm font-semibold">{l.name}</span>
                <span className={cn('text-xs', state === 'Sin apuntar' ? 'font-semibold text-[var(--signal)]' : 'text-white/65')}>{formatCallTime(l.call_at!)} · {state}</span>
              </button>
              <span className="mt-1 flex-1 w-px bg-[var(--portal-line-strong)]" aria-hidden="true" />
              <span className={cn('w-3 h-3 shrink-0 rounded-full', past ? 'bg-[var(--portal-line-strong)]' : 'bg-[var(--signal)]')} aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
