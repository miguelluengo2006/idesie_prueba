import Link from 'next/link';
import IdesieLogo from '@/components/home/IdesieLogo';
import LogoutButton from '@/components/jobs/LogoutButton';
import { OFFERS_PATH, type JobMember } from '@/lib/jobBoard';

/** Marco de la zona privada: barra con la marca, quién ha entrado y salir. */
export default function JobBoardFrame({ member, children }: { member: JobMember; children: React.ReactNode }) {
  const first = member.name.split(' ')[0] || member.email;
  return (
    <div className="home-root min-h-svh bg-[#e9f0fc]">
      <header className="field-navy">
        <div className="max-w-5xl mx-auto px-4 md:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
          <Link href={OFFERS_PATH} className="flex items-center gap-3" aria-label="Bolsa de empleo · inicio">
            <IdesieLogo tone="white" className="h-9 md:h-10" priority />
            <span className="hidden sm:inline text-xs font-semibold tracking-[0.22em] uppercase text-[var(--signal)]">Bolsa de empleo</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-sm text-[#c9d9f0]">Hola, {first}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 md:px-6 py-10 md:py-14">{children}</main>
    </div>
  );
}
