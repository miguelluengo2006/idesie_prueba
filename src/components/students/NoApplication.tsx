import StudentFrame from './StudentFrame';

export default function NoApplication({ name }: { name: string }) {
  return (
    <StudentFrame name={name}>
      <h1 className="font-kinetic font-bold text-3xl text-[#0a1f44]">No tienes ninguna solicitud abierta</h1>
      <p className="text-[#0d1522]/70 mt-3">Si quieres solicitar plaza en una nueva convocatoria, escríbenos y te la abrimos.</p>
    </StudentFrame>
  );
}
