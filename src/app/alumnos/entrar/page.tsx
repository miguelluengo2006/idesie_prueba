import type { Metadata } from 'next';
import IdesieLogo from '@/components/home/IdesieLogo';
import StudentRedeem from '@/components/students/StudentRedeem';

export const metadata: Metadata = {
  title: 'Entrando en tu espacio de alumno',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function EntrarAlumnoPage() {
  return (
    <div className="home-root field-navy min-h-svh flex flex-col items-center justify-center gap-10 px-6 text-center">
      <IdesieLogo tone="white" className="h-11" priority />
      <StudentRedeem />
    </div>
  );
}
