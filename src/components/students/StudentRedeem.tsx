'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { STUDENT_APP_PATH, STUDENT_PASSWORD_PATH, STUDENT_PATH } from '@/lib/students';

/** Lee el token del fragmento (#t=…), lo borra de la barra de direcciones y lo canjea por una sesión. */
export default function StudentRedeem() {
  const [error, setError] = useState('');
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get('t') || '';
    const choose = hash.get('p') === '1';
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) {
      setError('Este enlace no es válido.');
      return;
    }
    fetch('/api/students/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (res) => {
        // Sin contraseña todavía (o la ha olvidado): se la ofrecemos ahora, que acaba de demostrar que el email es suyo
        if (res.ok) window.location.replace(choose || (await res.json().catch(() => ({}))).hasPassword === false ? STUDENT_PASSWORD_PATH : STUDENT_APP_PATH);
        else setError((await res.json().catch(() => ({}))).error || 'El enlace no es válido o ha caducado.');
      })
      .catch(() => setError('No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.'));
  }, []);
  if (error) {
    return (
      <div className="max-w-sm">
        <h1 className="font-kinetic font-bold text-2xl">No hemos podido abrir tu espacio</h1>
        <p className="text-[#c9d9f0] mt-3">{error} Los enlaces caducan a los 30 minutos y solo sirven una vez.</p>
        <Link href={`${STUDENT_PATH}?entrar=1`} className="btn btn-cta !px-7 mt-8 inline-flex">
          Pedir un enlace nuevo
        </Link>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center gap-3 text-lg text-[#c9d9f0]">
      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Abriendo tu espacio…
    </p>
  );
}
