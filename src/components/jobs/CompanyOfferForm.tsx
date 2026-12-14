'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { COMPANY_SECTORS, CONTRACT_TYPES, TARGET_PROFILES } from '@/lib/jobBoard';

const field =
  'h-12 w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-3.5 text-[15px] text-[#0d1522] font-normal placeholder:text-[#0d1522]/40 focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25';
const area =
  'w-full rounded-xl border border-[#0a1f44]/20 bg-[#fff] px-3.5 py-3 text-[15px] text-[#0d1522] font-normal placeholder:text-[#0d1522]/40 focus:border-[#0063e6] focus:outline-none focus:ring-2 focus:ring-[#0063e6]/25 resize-y';
const lbl = 'flex flex-col gap-2 text-sm font-semibold text-[#0a1f44]';
const opt = <span className="font-normal text-[#0d1522]/50"> (opcional)</span>;

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-3xl bg-[#fff] p-6 md:p-9 shadow-[0_20px_50px_-35px_rgba(10,31,68,0.45)]">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden="true" className="font-kinetic font-bold text-xl md:text-2xl text-[#0a1f44] mb-6">{title}</h2>
      <div className="grid gap-5">{children}</div>
    </fieldset>
  );
}

/** Formulario público para que una empresa envíe una oferta a la bolsa (diseño «Canal de ofertas externas»). */
export default function CompanyOfferForm() {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState('');
  const today = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);

  if (sent)
    return (
      <div role="status" className="rounded-3xl bg-[#fff] p-8 md:p-12 shadow-[0_20px_50px_-35px_rgba(10,31,68,0.45)] max-w-2xl">
        <CheckCircle2 className="w-10 h-10 text-[#0063e6]" aria-hidden="true" />
        <h2 className="font-kinetic font-bold text-2xl md:text-3xl text-[#0a1f44] mt-5">Hemos recibido tu oferta</h2>
        <p className="text-[#0d1522]/75 leading-relaxed mt-3">
          Te hemos enviado un email a <b>{sent}</b> con un enlace privado para seguir su estado (en revisión, publicada, candidaturas) y cerrarla cuando cubras el puesto. Si no lo ves, mira en el correo no deseado.
        </p>
        <Link href="/empresas" className="inline-flex mt-6 font-semibold text-[#0052cc] hover:underline">
          Ver más servicios para empresas
        </Link>
      </div>
    );

  return (
    <form
      className="grid gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const body = {
          company: d.get('company'), cif: d.get('cif'), sector: d.get('sector'), web: d.get('web'),
          contactName: d.get('contactName'), contactEmail: d.get('contactEmail'), contactPhone: d.get('contactPhone'),
          title: d.get('title'), location: d.get('location'), modality: d.get('modality'), contract: d.get('contract'),
          vacancies: Number(d.get('vacancies')), salary: d.get('salary'), expiresAt: d.get('expiresAt') || null,
          description: d.get('description'), requirements: d.get('requirements'), profiles: d.getAll('profiles'),
          anonymous: d.get('anonymous') === 'on', privacy: d.get('privacy') === 'on', website: d.get('website'),
        };
        setSending(true);
        setError('');
        try {
          const res = await fetch('/api/public/job-offers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || 'No se pudo enviar la oferta.');
          setSent(String(body.contactEmail));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'No se pudo enviar la oferta.');
        } finally {
          setSending(false);
        }
      }}
    >
      <Block title="Datos de la empresa">
        <div className="grid sm:grid-cols-2 gap-5">
          <label className={lbl}>Nombre de la empresa<input name="company" required minLength={2} maxLength={120} autoComplete="organization" className={field} /></label>
          <label className={lbl}>CIF<input name="cif" required minLength={5} maxLength={20} className={field} /></label>
          <label className={lbl}>
            Sector
            <select name="sector" required defaultValue="" className={field}>
              <option value="" disabled>Elige uno</option>
              {COMPANY_SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={lbl}><span>Web{opt}</span><input name="web" type="url" inputMode="url" placeholder="https://" maxLength={300} className={field} /></label>
        </div>
      </Block>

      <Block title="Persona de contacto">
        <div className="grid sm:grid-cols-3 gap-5">
          <label className={lbl}>Nombre y apellidos<input name="contactName" required minLength={3} maxLength={120} autoComplete="name" className={field} /></label>
          <label className={lbl}>Email (recibirá las candidaturas)<input name="contactEmail" type="email" required maxLength={254} autoComplete="email" className={field} /></label>
          <label className={lbl}><span>Teléfono{opt}</span><input name="contactPhone" type="tel" maxLength={25} autoComplete="tel" className={field} /></label>
        </div>
      </Block>

      <Block title="La oferta">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <label className={lbl}>Puesto<input name="title" required minLength={3} maxLength={160} placeholder="Ej.: BIM Coordinator MEP" className={field} /></label>
          <label className={lbl}><span>Ubicación{opt}</span><input name="location" maxLength={120} placeholder="Ciudad, país" className={field} /></label>
          <label className={lbl}>
            Modalidad
            <select name="modality" defaultValue="presencial" className={field}>
              <option value="presencial">Presencial</option>
              <option value="hibrido">Híbrida</option>
              <option value="remoto">Remota</option>
            </select>
          </label>
          <label className={lbl}>
            Tipo de contrato
            <select name="contract" defaultValue={CONTRACT_TYPES[0]} className={field}>
              {CONTRACT_TYPES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={lbl}>N.º de vacantes<input name="vacancies" type="number" min={1} max={100} defaultValue={1} required className={field} /></label>
          <label className={lbl}><span>Salario bruto anual{opt}</span><input name="salary" maxLength={120} placeholder="Ej.: 32.000 – 38.000 €" className={field} /></label>
          <label className={lbl}><span>Fecha límite para candidaturas{opt}</span><input name="expiresAt" type="date" min={today} className={field} /></label>
        </div>
        <label className={lbl}>Descripción del puesto y funciones<textarea name="description" required minLength={30} maxLength={8000} rows={5} className={area} /></label>
        <label className={lbl}><span>Requisitos{opt}</span><textarea name="requirements" maxLength={4000} rows={4} className={area} /></label>
        <fieldset>
          <legend className="text-sm font-semibold text-[#0a1f44] mb-3">Perfil que buscas{opt}</legend>
          <div className="flex flex-wrap gap-2.5">
            {TARGET_PROFILES.map((p) => (
              <label key={p} className="flex items-center gap-2 rounded-full border border-[#0a1f44]/20 bg-[#fff] px-4 py-2.5 text-sm text-[#0d1522] cursor-pointer has-[:checked]:border-[#0063e6] has-[:checked]:bg-[#0063e6]/8">
                <input type="checkbox" name="profiles" value={p} className="w-4 h-4 accent-[#0063e6]" /> {p}
              </label>
            ))}
          </div>
        </fieldset>
      </Block>

      {/* Campo trampa para bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label>No rellenar<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <div className="rounded-3xl bg-[#fff] p-6 md:p-9 grid gap-5">
        <label className="flex items-start gap-3 text-sm text-[#0d1522]/85 cursor-pointer">
          <input type="checkbox" name="anonymous" className="mt-0.5 w-[18px] h-[18px] accent-[#0063e6]" />
          <span>
            <b className="text-[#0a1f44]">Publicar como empresa anónima.</b> Los alumnos verán «Empresa confidencial» en lugar de vuestro nombre.
          </span>
        </label>
        <p className="text-sm text-[#0d1522]/70">
          Recibirás un email con un enlace para seguir el estado de tu oferta (en revisión, publicada, candidaturas) y cerrarla cuando cubras el puesto.
        </p>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 border-t border-[#0a1f44]/10 pt-5">
          <label className="flex items-start gap-3 text-sm text-[#0d1522]/85 cursor-pointer max-w-xl">
            <input type="checkbox" name="privacy" required className="mt-0.5 w-[18px] h-[18px] accent-[#0063e6]" />
            <span>
              Acepto la{' '}
              <Link href="/privacidad" target="_blank" className="link-inline">política de privacidad</Link> y que IDESIE comparta esta oferta con sus alumnos y alumni.
            </span>
          </label>
          <button type="submit" disabled={sending} className="btn justify-center bg-[#0a1f44] text-[#fff] hover:bg-[#0063e6] min-h-[52px] px-8 shrink-0 disabled:opacity-70">
            {sending && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} {sending ? 'Enviando…' : 'Enviar oferta'}
          </button>
        </div>
        {error && <p role="alert" className="rounded-xl bg-[#fde8e6] text-[#b42318] px-4 py-3 text-sm">{error}</p>}
      </div>
    </form>
  );
}
