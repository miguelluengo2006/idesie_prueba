'use client';

import { useEffect, useState } from 'react';
import { crm } from '@/components/portal/crmApi';

export interface StudentTodo {
  id: string;
  name: string;
  what: string;
  href: string;
  cta: string;
}

type Application = { id: string; name: string; status: string; docs: { toReview: number }; pay: { overdue: number; toConfirm: number } };
type PlanRow = { id: string; firstName: string; lastName: string; status: string; overdue: number; shouldClose: boolean; shouldOpen: boolean; installments: { status: string }[] };

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export function admissionTodos(apps: Application[]): StudentTodo[] {
  return apps
    .filter((a) => !['rejected', 'withdrawn'].includes(a.status))
    .flatMap((a) => {
      const parts = [
        a.docs.toReview > 0 && n(a.docs.toReview, 'documento por revisar', 'documentos por revisar'),
        a.pay.toConfirm > 0 && n(a.pay.toConfirm, 'pago por confirmar', 'pagos por confirmar'),
        a.pay.overdue > 0 && n(a.pay.overdue, 'pago vencido', 'pagos vencidos'),
        a.status === 'submitted' && 'solicitud por decidir',
      ].filter(Boolean) as string[];
      return parts.length ? [{ id: `a-${a.id}`, name: a.name, what: parts.join(', '), href: `/portal/solicitudes?open=${a.id}`, cta: 'Revisar' }] : [];
    });
}

export function planTodos(plans: PlanRow[]): StudentTodo[] {
  return plans.flatMap((p) => {
    if (p.status === 'cancelled') return [];
    const claimed = p.installments.filter((i) => i.status === 'claimed').length;
    const parts = [
      claimed > 0 && n(claimed, 'cuota por confirmar', 'cuotas por confirmar'),
      p.overdue > 0 && n(p.overdue, 'cuota sin pagar', 'cuotas sin pagar'),
      p.shouldClose && 'toca cerrar su acceso',
      p.shouldOpen && 'toca abrir su acceso',
    ].filter(Boolean) as string[];
    return parts.length ? [{ id: `p-${p.id}`, name: `${p.firstName} ${p.lastName}`.trim(), what: parts.join(', '), href: `/portal/cuotas?open=${p.id}`, cta: 'Ver cuotas' }] : [];
  });
}

/** Lo que piden los alumnos: documentos, pagos y accesos. Si algo no carga se dice, para no dar por hecho que no hay nada. */
export function useStudentTodos(token?: string): { todos: StudentTodo[]; failed: boolean; ready: boolean } {
  const [state, setState] = useState<{ todos: StudentTodo[]; failed: boolean; ready: boolean }>({ todos: [], failed: false, ready: false });
  useEffect(() => {
    if (!token) return;
    let alive = true;
    Promise.allSettled([
      crm<{ applications: Application[] }>(token, '/api/admissions').then((d) => admissionTodos(d.applications)),
      crm<{ plans: PlanRow[] }>(token, '/api/installments').then((d) => planTodos(d.plans)),
    ]).then((r) => {
      if (alive) setState({ todos: r.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])), failed: r.some((x) => x.status === 'rejected'), ready: true });
    });
    return () => {
      alive = false;
    };
  }, [token]);
  return state;
}
