'use client';

import Link from 'next/link';
import { LogOut } from 'lucide-react';
import IdesieLogo from '@/components/home/IdesieLogo';
import { CONTACT } from '@/lib/bim';
import { STUDENT_APP_PATH, STUDENT_PATH } from '@/lib/students';

/** Marco del espacio de alumno: marca, saludo, ayuda por WhatsApp y salir. */
export default function StudentFrame({ name, children }: { name: string; children: React.ReactNode }) {
  const first = name.trim().split(/\s+/)[0] || '';
  return (
    <div className="home-root min-h-svh bg-[#e9f0fc]">
      <header className="field-navy">
        <div className="max-w-4xl mx-auto px-4 md:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
          <Link href={STUDENT_APP_PATH} className="flex items-center gap-3" aria-label="Espacio de alumno · inicio">
            <IdesieLogo tone="white" className="h-9 md:h-10" priority />
            <span className="hidden sm:inline text-xs font-semibold tracking-[0.22em] uppercase text-[var(--signal)]">Espacio de alumno</span>
          </Link>
          <div className="flex items-center gap-3">
            {first && <span className="hidden sm:inline text-sm text-[#c9d9f0]">Hola, {first}</span>}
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
      </header>
      <main className="max-w-4xl mx-auto px-4 md:px-6 py-10 md:py-14">{children}</main>
      <footer className="max-w-4xl mx-auto px-4 md:px-6 pb-12 text-sm text-[#0d1522]/60">
        ¿Dudas con tu admisión?{' '}
        <a href={CONTACT.whatsappHref} target="_blank" rel="noreferrer" className="font-semibold text-[#0052cc] hover:underline">
          Escríbenos por WhatsApp
        </a>{' '}
        o a{' '}
        <a href={`mailto:${CONTACT.email}`} className="font-semibold text-[#0052cc] hover:underline">
          {CONTACT.email}
        </a>
        .
      </footer>
    </div>
  );
}
