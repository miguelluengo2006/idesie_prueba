'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

/** Acceso a la bolsa de empleo sin contraseña: pide el email y el servidor envía un enlace de un solo uso. */
export default function JobBoardLogin() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const field =
    'h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] placeholder:text-[#0d1522]/40 focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25';

  if (state === 'sent') {
    return (
      <div role="status" className="mt-6 flex gap-3 rounded-2xl bg-[#fff] p-5 ring-1 ring-[#0063e6]/25">
        <CheckCircle2 className="w-6 h-6 shrink-0 text-[#0063e6]" aria-hidden="true" />
        <div className="text-sm text-[#0d1522]/80 leading-relaxed">
          <p className="font-semibold text-[#0a1f44]">Revisa tu correo</p>
          <p className="mt-1">{message}</p>
          <p className="mt-2 text-[#0d1522]/60">El enlace caduca en 15 minutos y solo sirve una vez.</p>
          <button type="button" onClick={() => setState('idle')} className="mt-3 font-semibold text-[#0052cc] hover:underline cursor-pointer">
            Usar otro email
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mt-6 flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setState('sending');
        setError('');
        try {
          const res = await fetch('/api/alumni/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: data.get('email'), remember: data.get('remember') === 'on', website: data.get('website') }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || 'No se pudo enviar el enlace.');
          setMessage(json.message);
          setState('sent');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'No se pudo enviar el enlace.');
          setState('idle');
        }
      }}
    >
      <label className="flex flex-col gap-2 text-sm font-semibold text-[#0a1f44]">
        Tu email
        <input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nombre@email.com" className={field} />
      </label>
      {/* Campo trampa: invisible para las personas, los bots lo rellenan */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label>
          No rellenar
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-[#0d1522]/75">
        <input type="checkbox" name="remember" className="w-[18px] h-[18px] accent-[#0063e6]" /> Recordarme en este dispositivo 30 días
      </label>
      {error && (
        <p role="alert" className="text-sm text-[#b42318]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={state === 'sending'}
        className="btn justify-center bg-[#0a1f44] text-[#fff] hover:bg-[#0063e6] min-h-[52px] mt-1 disabled:opacity-70"
      >
        {state === 'sending' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : null}
        {state === 'sending' ? 'Enviando…' : 'Enviarme el enlace de acceso'}
      </button>
    </form>
  );
}
