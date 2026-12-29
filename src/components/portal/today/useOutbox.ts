'use client';

import { useCallback, useEffect, useState } from 'react';
import { crm } from '@/components/portal/crmApi';
import type { OutboxItem } from '@/lib/outbox';
import type { WaTemplate } from '@/lib/waTemplates';

/** Lo que toca enviar hoy. Nada sale solo: se envía desde «Por enviar». */
export function useOutbox(token?: string) {
  const [state, setState] = useState<{ items: OutboxItem[]; templates: WaTemplate[]; failed: boolean; ready: boolean }>({ items: [], templates: [], failed: false, ready: false });
  const reload = useCallback(async () => {
    if (!token) return;
    await crm<{ items?: OutboxItem[]; templates?: WaTemplate[]; failed?: boolean }>(token, '/api/outbox').then(
      (d) => setState({ items: d.items || [], templates: d.templates || [], failed: !!d.failed, ready: true }),
      () => setState((s) => ({ ...s, failed: true, ready: true })),
    );
  }, [token]);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
