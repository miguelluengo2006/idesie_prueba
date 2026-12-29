import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import IdesieLogo from '@/components/home/IdesieLogo';
import StudentAccess from '@/components/students/StudentAccess';
import { CONTACT } from '@/lib/bim';
import { agencyOwner } from '@/lib/bookingServer';
import { CAMPUS_URL, STUDENT_APP_PATH } from '@/lib/students';
import { currentStudent, openCohorts } from '@/lib/studentsServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/alumnos' },
  title: 'Portal del alumno · Entra o solicita tu plaza',
  description: 'Solicita tu plaza en el Máster BIM de IDESIE, presencial u online, sube tu documentación y sigue tu admisión y tus pagos en un solo sitio.',
  robots: { index: false, follow: true },
};

export default async function AlumnosPage({ searchParams }: { searchParams: Promise<{ entrar?: string; modalidad?: string }> }) {
  if (await currentStudent()) redirect(STUDENT_APP_PATH);
  const owner = await agencyOwner();
  const cohorts = owner ? await openCohorts(owner.id) : [];
  const { entrar, modalidad } = await searchParams;
  return (
    <div className="home-root min-h-svh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="field-navy lg:flex lg:flex-col">
        <div className="relative h-44 sm:h-60 lg:h-auto lg:flex-1 lg:min-h-[320px]">
          <Image src="/img/aula-profesor-hd.webp" alt="Una clase en el aula de IDESIE, en Madrid" fill priority sizes="(min-width: 1024px) 46vw, 100vw" className="object-cover object-[60%_40%]" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-4 px-5 sm:px-10 lg:px-12 pt-5 lg:pt-9 pb-12 bg-gradient-to-b from-[#0a1f44] to-transparent">
            <Link href="/" aria-label={`${CONTACT.name} · inicio`}><IdesieLogo tone="white" className="h-9 lg:h-11" priority /></Link>
            <Link href="/" className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Volver a la web</Link>
          </div>
        </div>
        <div className="px-5 sm:px-10 lg:px-12 py-6 lg:py-11">
          <p className="font-kinetic font-bold text-2xl lg:text-[2.6rem] lg:leading-[1.1] text-balance">Tu admisión, de principio a fin</p>
          <p className="hidden lg:block text-[#c9d9f0] text-lg leading-relaxed mt-4 max-w-md">Aquí subes tus documentos, ves en qué punto está tu candidatura y haces tus pagos.</p>
        </div>
      </section>

      <section className="flex flex-col justify-center px-5 sm:px-10 py-9 lg:py-14">
        <div className="w-full max-w-lg mx-auto">
          <StudentAccess cohorts={cohorts} initialTab={entrar === '1' ? 'login' : 'apply'} initialModality={modalidad === 'online' ? 'online' : 'presencial'} />
          <p className="mt-9 pt-6 border-t border-[#0a1f44]/12 text-sm text-[#0d1522]/75">
            ¿Ya estás en clase? Tus clases y materiales están en el{' '}
            <a href={CAMPUS_URL} target="_blank" rel="noreferrer" className="font-semibold text-[#0052cc] underline underline-offset-4">Campus Virtual</a>.
          </p>
        </div>
      </section>
    </div>
  );
}
