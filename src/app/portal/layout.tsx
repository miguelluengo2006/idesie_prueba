'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthContext';
import { BrandedLoadingSpinner } from '@/components/ui/loading-logo';
import { useAgencyLogo } from '@/hooks/useAgencyLogo';
import { usePortalRole } from '@/components/portal/usePortalRole';
import { PortalBottomNav, PortalTopBar, SectionTabs } from '@/components/portal/PortalNav';
import LeadsProvider from '@/components/portal/LeadsProvider';
import CommandPalette from '@/components/portal/CommandPalette';
import GisellaPanel from '@/components/portal/gisella/GisellaPanel';
import { PortalRoleContext } from './context';
import { PortalThemeProvider, usePortalThemeState } from '@/components/portal/PortalTheme';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { logoUrl } = useAgencyLogo();
  const router = useRouter();
  const pathname = usePathname();
  const { role, passkeyRequired, loading: roleLoading } = usePortalRole();
  const { signOut } = useAuth();
  const [theme, setTheme] = usePortalThemeState();
  // El primer pintado es igual en servidor y navegador; el papel guardado en la sesión se usa después
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth');
    }
    // Redirect back to a pending invite if one was saved before login
    if (!authLoading && user) {
      try {
        const raw = localStorage.getItem('pending_invite');
        if (raw) {
          localStorage.removeItem('pending_invite');
          const { url, expires } = JSON.parse(raw);
          if (url && expires && Date.now() < expires) {
            router.replace(url);
          }
        }
      } catch { /* ignore malformed entries */ }
    }
  }, [authLoading, user, router]);

  if (!mounted || authLoading || !user || roleLoading) {
    return <BrandedLoadingSpinner logoUrl={logoUrl} />;
  }

  // El único panel es el CRM del equipo: una cuenta que no es del equipo no tiene nada que ver aquí
  if (role !== 'agency' && !passkeyRequired) {
    return (
      <div data-theme={theme} className="portal-ui min-h-[100dvh] flex items-center justify-center px-4">
        <div className="card-liquid rounded-3xl p-8 max-w-md text-center space-y-4">
          <h1 className="text-xl font-semibold">Esta cuenta no tiene acceso</h1>
          <p className="text-sm text-white/65">El panel es solo para el equipo de IDESIE. Cierra la sesión y entra con una cuenta del equipo.</p>
          <button
            onClick={async () => {
              await signOut();
              window.location.href = '/auth';
            }}
            className="px-6 h-11 rounded-full portal-cta text-sm cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  // Persona del equipo con la sesión abierta sin passkey: solo se le pide que vuelva a entrar con él
  if (passkeyRequired) {
    return (
      <div data-theme={theme} className="portal-ui min-h-[100dvh] flex items-center justify-center px-4">
        <div className="card-liquid rounded-3xl p-8 max-w-md text-center space-y-4">
          <h1 className="text-xl font-semibold">Entra con tu passkey</h1>
          <p className="text-sm text-white/65">Tu cuenta de administración se protege con huella, cara o PIN del móvil. Cierra esta sesión y entra con «Entrar con huella o passkey».</p>
          <button
            onClick={async () => {
              await signOut();
              window.location.href = '/auth';
            }}
            className="px-6 h-11 rounded-full portal-cta text-sm cursor-pointer"
          >
            Cerrar sesión y entrar con passkey
          </button>
        </div>
      </div>
    );
  }

  return (
    <PortalRoleContext.Provider value={{ role, passkeyRequired, loading: roleLoading }}>
      <PortalThemeProvider value={{ theme, setTheme }}>
      <LeadsProvider enabled={role === 'agency'}>
        <div data-theme={theme} className="portal-ui h-[100dvh] flex flex-col">
          <PortalTopBar />
          <Suspense fallback={null}><SectionTabs /></Suspense>
          {/* Cada página pinta su propia cabecera */}
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col md:flex-row">{children}</main>
          <PortalBottomNav />
          <CommandPalette />
          <Suspense fallback={null}><GisellaPanel /></Suspense>
        </div>
      </LeadsProvider>
      </PortalThemeProvider>
    </PortalRoleContext.Provider>
  );
}
