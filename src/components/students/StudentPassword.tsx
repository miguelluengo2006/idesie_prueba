'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { STUDENT_APP_PATH } from '@/lib/students';
import { PASSWORD_MAX, PASSWORD_MIN, passwordProblem } from '@/lib/studentPassword';

export function PasswordInput({ label, name, autoComplete, value, onChange, hint }: { label: string; name: string; autoComplete: 'current-password' | 'new-password'; value: string; onChange: (v: string) => void; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="grid gap-2">
      <label htmlFor={`pw-${name}`} className="text-sm font-semibold text-[#0a1f44]">{label}</label>
      <div className="relative">
        <input id={`pw-${name}`} name={name} type={show ? 'text' : 'password'} required maxLength={PASSWORD_MAX} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `pw-${name}-hint` : undefined} className="h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] pl-4 pr-14 text-[#0d1522] focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25" />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar contraseña' : 'Ver contraseña'} className="absolute right-0.5 top-0.5 w-11 h-11 grid place-items-center text-[#0a1f44]/75 hover:text-[#0a1f44] cursor-pointer">{show ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}</button>
      </div>
      {hint && <p id={`pw-${name}-hint`} className="text-sm text-[#0d1522]/70">{hint}</p>}
    </div>
  );
}

/** Crear o cambiar la contraseña. `mode`: con el enlace recién abierto no hace falta la actual; sin contraseña y sin enlace, se pide uno. */
export default function StudentPassword({ email, has, mode }: { email: string; has: boolean; mode: 'new' | 'current' | 'link' }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<'' | 'saved' | 'mailed'>('');

  async function call(url: string, method: string, body: unknown, ok: 'saved' | 'mailed') {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No se pudo guardar. Inténtalo de nuevo.');
      setDone(ok);
    } catch (e) {
      setError(e instanceof TypeError ? 'No hemos podido conectar. Inténtalo de nuevo.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const mail = () => call('/api/students/login', 'POST', { email, reset: true }, 'mailed');

  if (done) {
    return (
      <div role="status" className="max-w-lg">
        <CheckCircle2 className="w-10 h-10 text-[#0063e6]" aria-hidden="true" />
        <h1 className="font-kinetic font-bold text-3xl text-[#0a1f44] mt-4">{done === 'saved' ? 'Contraseña guardada' : 'Revisa tu correo'}</h1>
        <p className="text-[#0d1522]/80 leading-relaxed mt-3">{done === 'saved' ? `La próxima vez entra con ${email} y tu contraseña. Hemos cerrado tu sesión en los demás dispositivos.` : `Te hemos mandado un enlace a ${email}. Ábrelo y elige tu contraseña. Caduca en 30 minutos.`}</p>
        <Link href={STUDENT_APP_PATH} className="btn !px-7 bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] mt-7">Ir a mi candidatura</Link>
      </div>
    );
  }
  return (
    <div className="max-w-lg">
      <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44]">{has ? 'Cambia tu contraseña' : 'Crea tu contraseña'}</h1>
      <p className="text-[#0d1522]/80 leading-relaxed mt-3">{mode === 'link' ? `Para crearla necesitamos comprobar que eres tú. Te mandamos un enlace a ${email}.` : has ? `Es la que usas para entrar con ${email}.` : `Así entras con ${email} sin esperar un correo cada vez.`}</p>
      {mode === 'link' ? (
        <button type="button" onClick={mail} disabled={busy} className="btn !px-7 bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] mt-7 disabled:opacity-70">{busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Enviarme el enlace</button>
      ) : (
        <form
          className="mt-7 grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const bad = passwordProblem(next, email);
            if (bad) return setError(bad);
            call('/api/students/password', 'PUT', { password: next, current }, 'saved');
          }}
        >
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
          {mode === 'current' && <PasswordInput label="Contraseña actual" name="current" autoComplete="current-password" value={current} onChange={setCurrent} />}
          <PasswordInput label={has ? 'Contraseña nueva' : 'Tu contraseña'} name="next" autoComplete="new-password" value={next} onChange={setNext} hint={`Al menos ${PASSWORD_MIN} caracteres. Varias palabras seguidas son fáciles de recordar y difíciles de adivinar.`} />
          {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <button type="submit" disabled={busy} className="btn !px-7 bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] disabled:opacity-70">{busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Guardar contraseña</button>
            {mode === 'current' ? <button type="button" onClick={mail} disabled={busy} className="min-h-11 font-semibold text-[#0052cc] hover:underline cursor-pointer">No me acuerdo de la actual</button> : <Link href={STUDENT_APP_PATH} className="inline-flex items-center min-h-11 font-semibold text-[#0052cc] hover:underline">Ahora no</Link>}
          </div>
        </form>
      )}
      {mode === 'link' && error && <p role="alert" className="text-sm text-[#b42318] mt-4">{error}</p>}
    </div>
  );
}
