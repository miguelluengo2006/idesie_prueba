'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { JOB_BOARD_PATH, OFFERS_PATH } from '@/lib/jobBoard';

/**
 * Lee el token del fragmento (#t=…), lo borra de la barra de direcciones al instante y lo canjea por una sesión.
 * El fragmento nunca llega al servidor, a los registros ni a la analítica.
 */
export default function RedeemLink() {
  const [error, setError] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('t') || '';
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) {
      setError('Este enlace no es válido.');
      return;
    }
    fetch('/api/alumni/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (res) => {
        if (res.ok) window.location.replace(OFFERS_PATH);
        else setError((await res.json().catch(() => ({}))).error || 'El enlace no es válido o ha caducado.');
      })
      .catch(() => setError('No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.'));
  }, []);

  if (error) {
    return (
      <div className="max-w-sm">
        <h1 className="font-kinetic font-bold text-2xl">No hemos podido abrir tu sesión</h1>
        <p className="text-[#c9d9f0] mt-3">{error} Los enlaces caducan a los 15 minutos y solo sirven una vez.</p>
        <Link href={JOB_BOARD_PATH} className="btn btn-cta !px-7 mt-8 inline-flex">
          Pedir un enlace nuevo
        </Link>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center gap-3 text-lg text-[#c9d9f0]">
      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Abriendo tu sesión…
    </p>
  );
}
