'use client';

import { useAuth } from '@/components/AuthContext';
import AvailabilityEditor from '@/components/portal/AvailabilityEditor';
import GoogleMeetCard from '@/components/portal/GoogleMeetCard';
import { Page } from '@/components/portal/ui';
import { usePortalRoleContext } from '@/app/portal/context';

/** Cuándo se puede reservar una llamada en la web y con qué cuenta de Google se crea la reunión. */
export default function SchedulePage() {
  const { session } = useAuth();
  const { role } = usePortalRoleContext();
  if (role !== 'agency' || !session?.access_token) return null;
  return (
    <Page title="Mi horario" subtitle="Las horas que se ofrecen en la web" width="max-w-4xl">
      <AvailabilityEditor token={session.access_token} canEdit />
      <GoogleMeetCard token={session.access_token} />
    </Page>
  );
}
