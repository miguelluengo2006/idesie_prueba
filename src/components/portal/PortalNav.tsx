'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ExternalLink, LogOut, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import IdesieLogo from '@/components/home/IdesieLogo';
import { useAuth } from '@/components/AuthContext';
import { useLeadsContext, upcomingCalls } from '@/app/portal/leads/context';
import { OPEN_SEARCH_EVENT } from '@/components/portal/CommandPalette';
import { GisellaButton } from '@/components/portal/gisella/GisellaPanel';
import { usePortalTheme } from '@/components/portal/PortalTheme';
import { MAIN_SECTIONS, MORE_SECTIONS, locate } from '@/components/portal/nav';
import { conversationState } from '@/lib/conversation';
import { callDayKey, todayInBookingTz } from '@/lib/booking';

const openSearch = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));

/** Solo dos avisos, los que piden algo: chats que esperan respuesta y llamadas de hoy. */
function useBadges(): Record<string, number> {
  const { leads } = useLeadsContext();
  return useMemo(() => {
    const today = todayInBookingTz();
    return {
      agenda: upcomingCalls(leads).filter((l) => callDayKey(l.call_at!) === today).length,
      chats: leads.filter((l) => conversationState(l) === 'needs_team').length,
    };
  }, [leads]);
}

const BADGE_LABEL: Record<string, string> = { agenda: 'llamadas hoy', chats: 'esperan respuesta' };

/** Barra de arriba: logo, las cinco secciones, el buscador y el menú con lo que se usa de vez en cuando. */
export function PortalTopBar() {
  const pathname = usePathname();
  const badges = useBadges();
  const { theme } = usePortalTheme();
  const current = locate(pathname)?.section.id;
  return (
    <header className="shrink-0 relative z-40 border-b border-[var(--portal-line)] bg-[var(--portal-surface)]">
      <div className="h-14 md:h-16 px-4 md:px-8 flex items-center gap-4 lg:gap-8">
        <Link href="/portal" aria-label="IDESIE, ir a Hoy" className="shrink-0">
          <IdesieLogo tone={theme === 'dark' ? 'white' : 'blue'} className="h-7 md:h-8" priority />
        </Link>
        <nav aria-label="Secciones del CRM" className="hidden md:flex self-stretch items-stretch gap-1">
          {MAIN_SECTIONS.map((s) => {
            const active = s.id === current;
            const n = badges[s.id] || 0;
            return (
              <Link key={s.id} href={s.pages[0].href} aria-current={active ? 'page' : undefined} className="pn-top-link">
                {s.label}
                {n > 0 && <span className="pn-count" aria-label={`${n} ${BADGE_LABEL[s.id]}`}>{n > 99 ? '99+' : n}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={openSearch} className="pn-top-search" aria-label="Buscar una persona o una sección" title="Buscar (Ctrl o ⌘ + K)">
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Buscar persona</span>
          </button>
          <GisellaButton />
          <MoreNav current={current} />
        </div>
      </div>
    </header>
  );
}

function MoreNav({ current }: { current?: string }) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { theme, setTheme } = usePortalTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inMore = MORE_SECTIONS.find((s) => s.id === current);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const logout = async () => {
    await signOut();
    window.location.href = '/auth';
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="pn-more"
        className={cn('pn-top-search', inMore && '!text-[var(--signal)] !border-[var(--signal)]')}
      >
        {open ? <X className="w-4 h-4" aria-hidden="true" /> : <Menu className="w-4 h-4" aria-hidden="true" />}
        <span className="hidden sm:inline">Más</span>
        <span className="sr-only sm:hidden">Más opciones</span>
      </button>
      {open && (
        <div id="pn-more" className="pn-menu !w-[288px] !p-2">
          <nav aria-label="Más secciones" className="flex flex-col">
            {MORE_SECTIONS.map((s) => (
              <Link key={s.id} href={s.pages[0].href} onClick={() => setOpen(false)} aria-current={s.id === current ? 'page' : undefined} className={cn('pn-menu-item !min-h-11', s.id === current && 'font-semibold !text-[var(--signal)]')}>
                <s.icon aria-hidden="true" /> {s.label}
              </Link>
            ))}
          </nav>
          <div className="my-2 border-t border-[var(--portal-line)]" />
          <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="pn-menu-item !min-h-11">
            {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />} {theme === 'dark' ? 'Ver en claro' : 'Ver en oscuro'}
          </button>
          <Link href="/" target="_blank" className="pn-menu-item !min-h-11"><ExternalLink aria-hidden="true" /> Abrir la web</Link>
          <button type="button" onClick={logout} className="pn-menu-item !min-h-11"><LogOut aria-hidden="true" /> Cerrar sesión</button>
          {user?.email && <p className="px-3 pt-2 pb-1 text-xs text-white/50 truncate">{user.email}</p>}
        </div>
      )}
    </div>
  );
}

/** Pestañas de la sección actual. En el móvil se quitan con un chat abierto, para dejarle el sitio. */
export function SectionTabs() {
  const at = locate(usePathname());
  const chatOpen = !!useSearchParams()?.get('lead');
  if (!at || at.section.pages.length < 2) return null;
  return (
    <nav aria-label={`Dentro de ${at.section.label}`} className={cn('shrink-0 border-b border-[var(--portal-line)] px-4 md:px-8 overflow-x-auto scrollbar-hide', chatOpen && 'hidden md:block')}>
      <div className="mx-auto max-w-[1280px] flex gap-6">
        {at.section.pages.map((p) => (
          <Link key={p.href} href={p.href} aria-current={p.href === at.page.href ? 'page' : undefined} className="pn-sub-link">
            {p.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Móvil: las cinco secciones, siempre a mano con el pulgar. */
export function PortalBottomNav() {
  const current = locate(usePathname())?.section.id;
  const badges = useBadges();
  return (
    <nav aria-label="Secciones del CRM" className="md:hidden shrink-0 border-t border-[var(--portal-line)] bg-[var(--portal-surface)] grid grid-flow-col auto-cols-fr" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {MAIN_SECTIONS.map((s) => {
        const active = s.id === current;
        const n = badges[s.id] || 0;
        return (
          <Link key={s.id} href={s.pages[0].href} aria-current={active ? 'page' : undefined} className={cn('min-h-[58px] flex flex-col items-center justify-center gap-1 text-xs', active ? 'text-[var(--signal)] font-semibold' : 'text-white/65 font-medium')}>
            <span className="relative">
              <s.icon className="w-5 h-5" aria-hidden="true" />
              {n > 0 && <span className="pn-count absolute -top-2 left-3" aria-label={`${n} ${BADGE_LABEL[s.id]}`}>{n > 99 ? '99+' : n}</span>}
            </span>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
