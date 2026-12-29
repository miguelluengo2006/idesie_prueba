'use client';

import { useCallback, useEffect, useState } from 'react';
import { crm } from '@/components/portal/crmApi';
import type { OutboxItem } from '@/lib/outbox';

/** Lo que toca enviar hoy. Nada sale solo: se envía desde «Por enviar». */
export function useOutbox(token?: string) {
  const [state, setState] = useState<{ items: OutboxItem[]; failed: boolean; ready: boolean }>({ items: [], failed: false, ready: false });
  const reload = useCallback(async () => {
    if (!token) return;
    await crm<{ items?: OutboxItem[]; failed?: boolean }>(token, '/api/outbox').then(
      (d) => setState({ items: d.items || [], failed: !!d.failed, ready: true }),
      () => setState((s) => ({ ...s, failed: true, ready: true })),
    );
  }, [token]);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
