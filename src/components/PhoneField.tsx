'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { OTHER_COUNTRY, PHONE_COUNTRIES, fullPhone, phoneCountry, phoneProblem, splitPhone } from '@/lib/phoneCountries';
import { countryFromTz } from '@/lib/booking';

/**
 * Teléfono con el país elegido de una lista. Propone el del dispositivo y, si se pega o autocompleta un número con
 * prefijo, cambia el país solo. Devuelve siempre el número completo («+57 3000000000») y qué le falta, si le falta algo.
 */
export default function PhoneField({
  id, name, value = '', onChange, onBlur, className, invalid, describedBy, required,
}: {
  id?: string;
  /** Para formularios que se leen con FormData */
  name?: string;
  value?: string;
  onChange?: (full: string, problem: string | null) => void;
  onBlur?: () => void;
  /** Estilo de los campos del formulario donde va */
  className: string;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
}) {
  const start = splitPhone(value);
  const [code, setCode] = useState(start?.code ?? '');
  const [typed, setTyped] = useState(start?.national ?? value);
  const inputRef = useRef<HTMLInputElement>(null);

  const update = (nextCode: string, nextTyped: string) => {
    setCode(nextCode);
    setTyped(nextTyped);
    onChange?.(fullPhone(nextCode, nextTyped), phoneProblem(nextCode, nextTyped));
  };

  // País del dispositivo como propuesta; si no se reconoce, tiene que elegirlo
  useEffect(() => {
    if (code) return;
    let guess: string | undefined;
    try {
      guess = countryFromTz(Intl.DateTimeFormat().resolvedOptions().timeZone)?.code;
    } catch { /* sin zona horaria */ }
    if (guess === 'IC') guess = 'ES';
    if (guess && phoneCountry(guess)) update(guess, typed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Con FormData es el propio navegador quien impide enviar un número incompleto
  const problem = phoneProblem(code, typed);
  useEffect(() => {
    if (name) inputRef.current?.setCustomValidity((required || typed.trim()) && problem ? problem : '');
  }, [name, required, typed, problem]);

  const country = phoneCountry(code);
  return (
    <div className="flex gap-1.5">
      <div className="relative shrink-0">
        <select
          aria-label="País del teléfono"
          value={code}
          onChange={(e) => {
            update(e.target.value, typed);
            inputRef.current?.focus();
          }}
          onBlur={onBlur}
          className="peer absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer text-base text-[#0a1f44] bg-[#fff]"
        >
          <option value="" disabled>Elige tu país</option>
          {PHONE_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{`${c.name} (+${c.dial})`}</option>)}
          <option value={OTHER_COUNTRY}>Otro país</option>
        </select>
        <span aria-hidden="true" className={`${className} !w-auto h-full inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:-outline-offset-[3px] peer-focus-visible:outline-[#0063e6]`}>
          {country ? `${country.code} +${country.dial}` : code === OTHER_COUNTRY ? 'Otro' : 'País'}
          <ChevronDown className="w-4 h-4 opacity-70" />
        </span>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={typed}
        required={required}
        onChange={(e) => {
          const pasted = splitPhone(e.target.value, code);
          // Solo cuando ya está el número entero: mientras escribe «+5…» aún no se sabe el país
          if (pasted && phoneCountry(pasted.code)!.len.includes(pasted.national.length)) update(pasted.code, pasted.national);
          else update(code, e.target.value);
        }}
        onBlur={onBlur}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        placeholder={country ? 'Tu número' : code === OTHER_COUNTRY ? '+ prefijo y número' : 'Elige país y escribe'}
        className={`${className} min-w-0 flex-1`}
      />
      {name && <input type="hidden" name={name} value={fullPhone(code, typed)} />}
    </div>
  );
}
