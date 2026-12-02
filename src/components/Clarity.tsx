'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { whenConsented } from '@/lib/cookieConsent';
import { CLARITY_ID, loadClarity } from '@/lib/clarity';
import { PRIVATE_PREFIXES } from '@/lib/analyticsFilter';

/**
 * Carga Microsoft Clarity solo con consentimiento de análisis y nunca en el panel, el acceso ni las invitaciones
 * (ahí hay datos de alumnos y leads que no deben grabarse).
 */
export default function Clarity() {
  const pathname = usePathname() || '/';
  const excluded = PRIVATE_PREFIXES.some((p) => pathname.startsWith(p)) || pathname.startsWith('/auth');

  useEffect(() => {
    if (!CLARITY_ID) return;
    if (excluded) {
      // Si se cargó en la web pública y se entra al panel sin recargar, deja de grabar
      window.clarity?.('stop');
      return;
    }
    window.clarity?.('start');
    return whenConsented('analytics', () => loadClarity(CLARITY_ID)); // idempotente
  }, [excluded]);

  return null;
}
