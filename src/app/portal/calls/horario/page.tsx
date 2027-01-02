'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import AvailabilityEditor from '@/components/portal/AvailabilityEditor';
import CalendlyCard, { type CalendlyStatus } from '@/components/portal/CalendlyCard';
import GoogleMeetCard from '@/components/portal/GoogleMeetCard';
import { Page } from '@/components/portal/ui';
import { usePortalRoleContext } from '@/app/portal/context';

/**
 * Dónde se reservan las llamadas. Con Calendly conectado el horario y la videollamada se llevan allí;
 * sin él, el calendario propio de la web y la cuenta de Google para los enlaces de Meet.
 */
export default function SchedulePage() {
  const { session } = useAuth();
  const { role } = usePortalRoleContext();
  const [calendly, setCalendly] = useState<boolean | null>(null);
  const onStatus = useCallback((s: CalendlyStatus) => setCalendly(s.configured), []);
  if (role !== 'agency' || !session?.access_token) return null;
  return (
    <Page title="Mi horario" subtitle={calendly ? 'Las llamadas se reservan en Calendly' : 'Las horas que se ofrecen en la web'} width="max-w-4xl">
      <CalendlyCard token={session.access_token} onStatus={onStatus} />
      {calendly === false && (
        <>
          <AvailabilityEditor token={session.access_token} canEdit />
          <GoogleMeetCard token={session.access_token} />
        </>
      )}
    </Page>
  );
}
