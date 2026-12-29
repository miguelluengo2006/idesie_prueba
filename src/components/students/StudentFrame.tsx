'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { KeyRound, LogOut } from 'lucide-react';
import IdesieLogo from '@/components/home/IdesieLogo';
import { CONTACT } from '@/lib/bim';
import { STUDENT_APP_PATH, STUDENT_MASTER_PATH, STUDENT_PASSWORD_PATH, STUDENT_PATH, STUDENT_PAY_PATH } from '@/lib/students';

/** Marco del espacio de alumno: marca, saludo, ayuda por WhatsApp y salir. */
export default function StudentFrame({ name, tabs = false, payDue = false, bleed = false, children }: { name: string; tabs?: boolean; payDue?: boolean; /** La página pone sus propios márgenes y su ayuda (Mi candidatura) */ bleed?: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const first = name.trim().split(/\s+/)[0] || '';
  return (
    <div className="home-root min-h-svh bg-[#e9f0fc]">
      <header className="field-navy">
        <div className="max-w-5xl mx-auto px-4 md:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
          <Link href={STUDENT_APP_PATH} className="flex items-center gap-3" aria-label="Espacio de alumno · inicio">
            <IdesieLogo tone="white" className="h-9 md:h-10" priority />
            <span className="hidden sm:inline text-xs font-semibold tracking-[0.22em] uppercase text-[var(--signal)]">Espacio de alumno</span>
          </Link>
          <div className="flex items-center gap-3">
            {first && !bleed && <span className="hidden sm:inline text-sm text-[#c9d9f0]">Hola, {first}</span>}
            <Link href={STUDENT_PASSWORD_PATH} aria-current={path === STUDENT_PASSWORD_PATH ? 'page' : undefined} className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 text-sm font-semibold hover:underline">
              <KeyRound className="w-4 h-4" aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Mi contraseña</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/students/logout', { method: 'POST' }).catch(() => null);
                window.location.replace(STUDENT_PATH);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[#fff]/30 px-4 min-h-10 text-sm font-semibold hover:bg-[#fff] hover:text-[#0a1f44] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" /> Salir
            </button>
          </div>
        </div>
        {tabs && (
          <nav aria-label="Apartados de tu espacio" className="max-w-5xl mx-auto px-4 md:px-6 flex gap-5 sm:gap-7">
            {[{ href: STUDENT_APP_PATH, label: 'Mi candidatura' }, { href: STUDENT_MASTER_PATH, label: 'Mi máster' }, { href: STUDENT_PAY_PATH, label: 'Pagos' }].map((t) => (
              <Link key={t.href} href={t.href} aria-current={path === t.href ? 'page' : undefined} className={`inline-flex items-center gap-2 min-h-12 border-b-[3px] font-semibold transition-colors ${path === t.href ? 'border-[#7db4ff] text-[#fff]' : 'border-transparent text-[#c9d9f0] hover:text-[#fff]'}`}>
                {t.label}
                {payDue && t.href === STUDENT_PAY_PATH && <span className="rounded-full bg-[#ffba08] sm:bg-[#fff] text-[#0a1f44] w-2.5 h-2.5 sm:w-auto sm:h-auto sm:px-2 sm:py-0.5 text-xs font-semibold"><span className="sr-only sm:not-sr-only">Pendiente</span></span>}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main className={bleed ? undefined : 'max-w-5xl mx-auto px-4 md:px-6 py-10 md:py-14'}>{children}</main>
      {!bleed && <footer className="max-w-5xl mx-auto px-4 md:px-6 pb-12 text-sm text-[#0d1522]/60">
        ¿Dudas con tu admisión?{' '}
        <a href={CONTACT.whatsappHref} target="_blank" rel="noreferrer" className="font-semibold text-[#0052cc] hover:underline">
          Escríbenos por WhatsApp
        </a>{' '}
        o a{' '}
        <a href={`mailto:${CONTACT.email}`} className="font-semibold text-[#0052cc] hover:underline">
          {CONTACT.email}
        </a>
        .
      </footer>}
    </div>
  );
}
