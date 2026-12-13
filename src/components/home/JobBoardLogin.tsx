'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';

/**
 * Formulario de entrada a la bolsa de empleo. Todavía no hay validación contra el Campus Virtual, así que NO envía
 * ni guarda nada: al pulsar «Entrar» avisa de que el acceso abre pronto. Cuando se decida cómo se valida, se
 * conecta aquí (y nunca se guardan contraseñas en la web).
 */
export default function JobBoardLogin() {
  const [notice, setNotice] = useState(false);
  const field =
    'h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] placeholder:text-[#0d1522]/40 focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25';
  return (
    <form
      className="mt-6 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.currentTarget.reset();
        setNotice(true);
      }}
    >
      <label className="flex flex-col gap-2 text-sm font-semibold text-[#0a1f44]">
        Usuario o email
        <input name="user" type="text" autoComplete="username" required placeholder="nombre@email.com" className={field} />
      </label>
      <label className="flex flex-col gap-2 text-sm font-semibold text-[#0a1f44]">
        Contraseña
        <input name="password" type="password" autoComplete="current-password" required placeholder="••••••••" className={field} />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2 text-[#0d1522]/75">
          <input type="checkbox" name="remember" className="w-[18px] h-[18px] accent-[#0063e6]" /> Recordarme
        </label>
        <a href="https://aula.idesie.com/" target="_blank" rel="noopener noreferrer" className="text-[#0052cc] hover:underline">
          ¿Has olvidado tu contraseña?
        </a>
      </div>
      <button type="submit" className="btn justify-center bg-[#0a1f44] text-[#fff] hover:bg-[#0063e6] min-h-[52px] mt-1">
        Entrar
      </button>
      {notice && (
        <p role="status" className="flex gap-2.5 rounded-xl bg-[#fff] p-4 text-sm text-[#0d1522]/80 ring-1 ring-[#0063e6]/25">
          <Info className="w-5 h-5 shrink-0 text-[#0063e6]" aria-hidden="true" />
          Estamos terminando la bolsa de empleo. Muy pronto podrás entrar aquí con tu usuario del Campus Virtual.
        </p>
      )}
    </form>
  );
}
