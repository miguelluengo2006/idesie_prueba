'use client';

import PhoneField from '@/components/PhoneField';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { STUDENT_APP_PATH, type ProgramId } from '@/lib/students';
import { ONLINE_OPEN, WAITLIST_HREF } from '@/lib/onlineStatus';
import { PasswordInput } from './StudentPassword';
import { CheckCircle2, Loader2 } from 'lucide-react';

const OPTIONS: [ProgramId, string, string][] = [['mbim', 'Máster BIM', 'Presencial en Madrid'], ['mbbe', 'Máster BIM & Building Engineering', 'Presencial en Madrid'], ['mbim-online', 'Máster BIM', 'Online']];

type Cohort = { id: string; name: string; starts_at: string };

const field =
  'h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-4 text-[#0d1522] placeholder:text-[#0d1522]/40 focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25';
const labelCls = 'flex flex-col gap-2 text-sm font-semibold text-[#0a1f44]';

const startLabel = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
      <label>
        No rellenar
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

function Sent({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <div role="status" className="mt-6 flex gap-3 rounded-2xl bg-[#fff] p-5 ring-1 ring-[#0063e6]/25">
      <CheckCircle2 className="w-6 h-6 shrink-0 text-[#0063e6]" aria-hidden="true" />
      <div className="text-sm text-[#0d1522]/80 leading-relaxed">
        <p className="font-semibold text-[#0a1f44]">Revisa tu correo</p>
        <p className="mt-1">{message}</p>
        <p className="mt-2 text-[#0d1522]/60">El enlace caduca en 30 minutos y solo sirve una vez.</p>
        <button type="button" onClick={onBack} className="mt-3 font-semibold text-[#0052cc] hover:underline cursor-pointer">
          Volver
        </button>
      </div>
    </div>
  );
}

/** Puerta del espacio de alumnos: solicitar plaza (crea el espacio) o entrar con el email si ya lo tiene. */
export default function StudentAccess({ cohorts, initialTab = 'apply', initialModality = 'presencial' }: { cohorts: Cohort[]; initialTab?: 'apply' | 'login'; initialModality?: 'presencial' | 'online' }) {
  const [tab, setTab] = useState<'apply' | 'login'>(initialTab);
  const [program, setProgram] = useState<ProgramId>(initialModality === 'online' && ONLINE_OPEN ? 'mbim-online' : 'mbim');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);

  async function send(url: string, body: Record<string, unknown>) {
    setState('sending');
    setError('');
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No se pudo enviar. Inténtalo de nuevo.');
      setMessage(json.message);
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setState('idle');
    }
  }

  /** Enlace al email: para entrar sin contraseña o para elegir otra */
  function mail(reset: boolean) {
    // Aquí la contraseña no hace falta: se comprueba solo el email
    if (!emailRef.current?.reportValidity()) return;
    send('/api/students/login', { email, reset });
  }

  async function enter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const website = new FormData(e.currentTarget).get('website');
    setState('sending');
    setError('');
    try {
      const res = await fetch('/api/students/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, website }) });
      if (res.ok) return window.location.replace(STUDENT_APP_PATH);
      setError((await res.json().catch(() => ({}))).error || 'No hemos podido entrar. Inténtalo de nuevo.');
    } catch {
      setError('No hemos podido conectar. Inténtalo de nuevo.');
    }
    setState('idle');
  }

  const tabBtn = (id: 'apply' | 'login', label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => {
        setTab(id);
        setError('');
        setState('idle');
      }}
      className={`flex-1 min-h-11 rounded-full text-sm font-semibold transition-colors cursor-pointer ${tab === id ? 'bg-[#0a1f44] text-[#fff]' : 'text-[#0a1f44]/70 hover:text-[#0a1f44]'}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44]">{tab === 'login' ? 'Entra en tu espacio' : 'Solicita tu plaza'}</h1>
      <p className="text-[#0d1522]/75 mt-3 mb-7">{tab === 'login' ? 'Usa el email con el que pediste plaza o con el que te invitó admisiones.' : 'Te creamos tu espacio y te llega el acceso al email. Los documentos los subes después, a tu ritmo.'}</p>
      <div role="tablist" aria-label="Acceso al espacio de alumnos" className="flex gap-1 rounded-full bg-[#eef3fc] p-1">
        {tabBtn('login', 'Ya tengo mi espacio')}
        {tabBtn('apply', 'Solicitar plaza')}
      </div>

      {state === 'sent' ? (
        <Sent message={message} onBack={() => setState('idle')} />
      ) : tab === 'apply' ? (
        <form
          className="mt-6 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            send('/api/students/apply', {
              name: d.get('name'),
              email: d.get('email'),
              phone: d.get('phone'),
              country: d.get('country'),
              program,
              cohortId: d.get('cohortId') || null,
              privacy: d.get('privacy') === 'on',
              website: d.get('website'),
            });
          }}
        >
          <fieldset>
            <legend className="text-sm font-semibold text-[#0a1f44] mb-2">Máster</legend>
            <div className="grid gap-2">
              {OPTIONS.filter(([m]) => ONLINE_OPEN || m !== 'mbim-online').map(([m, title, where]) => (
                <label key={m} className={`min-h-12 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 text-sm font-semibold cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#0063e6] ${program === m ? 'bg-[#0a1f44] text-[#fff]' : 'bg-[#fff] text-[#0a1f44] ring-1 ring-[#0a1f44]/20'}`}>
                  <input type="radio" name="program" value={m} checked={program === m} onChange={() => setProgram(m)} className="sr-only" />
                  <span>{title}</span><span className="font-normal">{where}</span>
                </label>
              ))}
            </div>
            {!ONLINE_OPEN && <p className="mt-3 text-sm text-[#0d1522]/75">El Máster BIM Online abre próximamente. <Link href={WAITLIST_HREF} className="font-semibold text-[#0052cc] underline underline-offset-2">Avísame cuando abra</Link></p>}
          </fieldset>
          <label className={labelCls}>
            Nombre y apellidos
            <input name="name" required minLength={3} maxLength={160} autoComplete="name" className={field} />
          </label>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={labelCls}>
              Email
              <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="nombre@email.com" className={field} />
            </label>
            <label className={labelCls}>
              Teléfono
              <PhoneField name="phone" required className={field} />
            </label>
          </div>
          <label className={labelCls}>
            País de residencia
            <input name="country" maxLength={80} autoComplete="country-name" className={field} />
          </label>
          {program === 'mbim' && cohorts.length > 0 && (
            <label className={labelCls}>
              Convocatoria
              <select name="cohortId" defaultValue={cohorts[0].id} className={`${field} cursor-pointer`}>
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    Empieza el {startLabel(c.starts_at)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Honeypot />
          <label className="flex items-start gap-2 text-sm text-[#0d1522]/75">
            <input type="checkbox" name="privacy" required className="mt-0.5 w-[18px] h-[18px] shrink-0 accent-[#0063e6]" />
            <span>
              He leído y acepto la{' '}
              <Link href="/privacidad" className="font-semibold text-[#0052cc] underline underline-offset-2">
                política de privacidad
              </Link>
              . Usaremos tus datos y documentos solo para tramitar tu admisión.
            </span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-[#b42318]">
              {error}
            </p>
          )}
          <button type="submit" disabled={state === 'sending'} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] mt-1 disabled:opacity-70">
            {state === 'sending' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : null}
            {state === 'sending' ? 'Enviando…' : 'Solicitar plaza'}
          </button>
          <p className="text-xs text-[#0d1522]/60">Te enviamos un enlace a tu email para entrar en tu espacio y subir la documentación.</p>
        </form>
      ) : (
        <form className="mt-6 flex flex-col gap-4" onSubmit={enter}>
          <label className={labelCls}>
            Tu email
            <input ref={emailRef} name="email" type="email" required maxLength={254} autoComplete="username" placeholder="nombre@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <PasswordInput label="Tu contraseña" name="password" autoComplete="current-password" value={password} onChange={setPassword} />
          <Honeypot />
          {error && (
            <p role="alert" className="text-sm text-[#b42318]">
              {error}
            </p>
          )}
          <button type="submit" disabled={state === 'sending'} className="btn justify-center bg-[#0063e6] text-[#fff] hover:bg-[#0052cc] min-h-[52px] mt-1 disabled:opacity-70">
            {state === 'sending' && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
            Entrar
          </button>
          <button type="button" disabled={state === 'sending'} onClick={() => mail(true)} className="self-start min-h-11 text-sm font-semibold text-[#0052cc] hover:underline cursor-pointer">He olvidado mi contraseña</button>
          <div className="rounded-2xl bg-[#eef3fc] p-5">
            <p className="font-semibold text-[#0a1f44]">¿Aún no tienes contraseña?</p>
            <p className="text-sm text-[#0d1522]/75 mt-1">Escribe tu email arriba y te mandamos un enlace para entrar. Dentro podrás crearla.</p>
            <button type="button" disabled={state === 'sending'} onClick={() => mail(false)} className="mt-3 rounded-full bg-[#fff] ring-1 ring-[#0a1f44]/20 hover:ring-[#0063e6] px-5 min-h-11 text-sm font-semibold text-[#0a1f44] cursor-pointer">Enviarme un enlace</button>
          </div>
        </form>
      )}
    </div>
  );
}
