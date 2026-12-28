'use client';

import { usePortalRoleContext } from './context';
import Today from '@/components/portal/today/Today';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

/**
 * /portal — la portada del CRM («Hoy»).
 */
export default function PortalHomePage() {
  const { role, loading } = usePortalRoleContext();

  if (loading || role !== 'agency') return null;

  return (
    <ErrorBoundary fallbackTitle="Error en el panel" fallbackMessage="Algo ha fallado al cargar el panel. Inténtalo de nuevo.">
      <Today />
    </ErrorBoundary>
  );
}
