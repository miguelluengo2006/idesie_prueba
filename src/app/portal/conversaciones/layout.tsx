'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePortalRoleContext } from '@/app/portal/context';

export default function ConversationsLayout({ children }: { children: React.ReactNode }) {
  const { role, loading: roleLoading } = usePortalRoleContext();
  const router = useRouter();

  // Los leads (con su último mensaje de WhatsApp) los carga LeadsProvider para todo el panel
  useEffect(() => {
    if (!roleLoading && role !== 'agency') router.replace('/portal');
  }, [role, roleLoading, router]);

  if (role !== 'agency') return null;

  return (
    <div className="flex-1 min-w-0 overflow-hidden flex flex-col">
      <Suspense fallback={null}>{children}</Suspense>
    </div>
  );
}
