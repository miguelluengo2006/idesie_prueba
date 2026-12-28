import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import IdesieLogo from '@/components/home/IdesieLogo';
import StudentAccess from '@/components/students/StudentAccess';
import { CONTACT } from '@/lib/bim';
import { agencyOwner } from '@/lib/bookingServer';
import { STUDENT_APP_PATH } from '@/lib/students';
import { currentStudent, openCohorts } from '@/lib/studentsServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/alumnos' },
  title: 'Espacio de alumnos · Solicita tu plaza en el Máster BIM',
  description: 'Solicita tu plaza en el Máster BIM de IDESIE, presencial u online, sube tu documentación y sigue tu admisión y tus pagos en un solo sitio.',
  robots: { index: false, follow: true },
};

const STEPS = [
  { n: '01', title: 'Solicita tu plaza', text: 'Te creamos tu espacio y te llega el acceso al email.' },
  { n: '02', title: 'Sube tu documentación', text: 'Desde el móvil o el ordenador, en PDF o foto.' },
  { n: '03', title: 'Admisión y pagos', text: 'Revisamos tu solicitud y aquí ves cada paso y cada pago.' },
];

export default async function AlumnosPage({ searchParams }: { searchParams: Promise<{ entrar?: string; modalidad?: string }> }) {
  if (await currentStudent()) redirect(STUDENT_APP_PATH);
  const owner = await agencyOwner();
  const cohorts = owner ? await openCohorts(owner.id) : [];
  const { entrar, modalidad } = await searchParams;
  return (
    <div className="home-root min-h-svh flex flex-col lg:flex-row bg-[#e9f0fc]">
      <section className="field-navy lg:w-[46%] px-6 sm:px-12 lg:px-16 py-10 lg:py-14 flex flex-col justify-between gap-12">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label={`${CONTACT.name} · inicio`}>
            <IdesieLogo tone="white" className="h-10" priority />
          </Link>
          <span className="sr-only">Espacio de alumnos</span>
          <Link href="/masters" className="inline-flex items-center gap-2 text-sm text-[#c9d9f0] hover:text-[#fff] transition-colors">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Los másteres
          </Link>
        </div>
        <div>
          <h1 className="font-kinetic font-bold text-4xl sm:text-5xl leading-[1.05] max-w-xl text-balance">Tu plaza en el Máster BIM.</h1>
          <p className="text-lg text-[#c9d9f0] leading-relaxed mt-5 max-w-md">Toda tu admisión en un solo sitio: documentación, estado de tu solicitud, llamada y pagos.</p>
        </div>
        <ol className="grid gap-5 max-w-md">
          {STEPS.map((s) => (
            <li key={s.n} className="grid grid-cols-[2.5rem_1fr] gap-3">
              <span className="font-kinetic font-bold text-[var(--signal)] tabular-nums">{s.n}</span>
              <span>
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-[#c9d9f0] mt-0.5">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="lg:w-[54%] flex items-center justify-center px-6 py-12 lg:py-14">
        <div className="w-full max-w-lg">
          <h2 className="font-kinetic font-bold text-3xl text-[#0a1f44]">Empieza tu admisión</h2>
          <p className="text-[#0d1522]/70 mt-2 mb-6">Si admisiones ya te ha invitado, entra con tu email.</p>
          <StudentAccess cohorts={cohorts} initialTab={entrar === '1' ? 'login' : 'apply'} initialModality={modalidad === 'online' ? 'online' : 'presencial'} />
        </div>
      </section>
    </div>
  );
}
