'use client';

import { useEffect, useState } from 'react';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import FloorPicker from './FloorPicker';
import ProgramButton from './ProgramButton';
import { PROGRAMS, PROGRAM_EVENT, type ProgramKey } from './EnrollForm';
import { AI_BLOCKS, CATALOG, CATALOG_ROLES } from '@/lib/landingCatalog';
import { metaTrackCustom } from '@/lib/metaPixel';
import { gaEvent } from '@/lib/googleAnalytics';

const LO = 25;
const HI = 55;
const pct = (v: number) => ((v - LO) / (HI - LO)) * 100;
const h3 = 'text-[24px] md:text-[30px] leading-tight font-semibold tracking-[-0.015em] text-[var(--ink)]';

/** El catálogo del máster sin PDF: se elige modalidad y cambian módulos, calendario y herramientas. */
export default function Catalog() {
  const [program, setProgram] = useState<ProgramKey>('presencial');
  const c = CATALOG[program];

  // Si ya eligió modalidad en otra parte de la página o en el enlace, el catálogo se abre en esa
  useEffect(() => {
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<ProgramKey>).detail;
      if (p in PROGRAMS) setProgram(p);
    };
    window.addEventListener(PROGRAM_EVENT, onPick);
    const q = new URLSearchParams(window.location.search).get('modalidad');
    if (q === 'online' || q === 'presencial') setProgram(q);
    return () => window.removeEventListener(PROGRAM_EVENT, onPick);
  }, []);

  const pick = (p: ProgramKey) => {
    setProgram(p);
    metaTrackCustom('CatalogView', { program: p });
    gaEvent('catalog_view', { program: p });
  };

  const months = c.timeline.spans.reduce((s, x) => s + x.months, 0);

  return (
    <>
      <div className="grid lg:grid-cols-12 gap-x-8 gap-y-7 lg:items-end">
        <div className="lg:col-span-8">
          <h2 id="temario-title" className="display text-[clamp(1.9rem,3.6vw,3.4rem)] max-w-[18ch] text-balance">El programa, planta por planta</h2>
          <p className="mt-5 text-[17px] md:text-[21px] leading-relaxed text-[var(--muted)] max-w-[52ch]">{c.intro}{program === 'online' && !ONLINE_OPEN && <strong className="block mt-3 text-[var(--ink)]">Todavía no está abierto: abre próximamente.</strong>}</p>
        </div>
        <fieldset className="lg:col-span-4">
          <legend className="sr-only">Modalidad del programa</legend>
          <div className="seg seg-light">
            {(Object.keys(PROGRAMS) as ProgramKey[]).map((k) => (
              <label key={k} className="cut">
                <input type="radio" name="catalogo" value={k} checked={program === k} onChange={() => pick(k)} />
                {PROGRAMS[k].label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="mt-10 md:mt-14">
        <FloorPicker key={program} floors={c.floors} />
      </div>

      {program === 'presencial' && (
        <div className="mt-20 md:mt-28">
          <h3 className={h3}>El módulo de IA, sesión a sesión</h3>
          <p className="mt-3 text-[17px] leading-relaxed text-[var(--muted)] max-w-[60ch]">
            8 sesiones de 4,5 horas con José Carlos Martín Mateos, arquitecto, matemático y responsable de IA y BIM en L35 Architects.
          </p>
          <ol className="mt-8 grid gap-x-1.5 gap-y-9 md:grid-cols-2 lg:grid-cols-[1.35fr_2fr_2fr_2.6fr]">
            {AI_BLOCKS.map((b) => (
              <li key={b.title}>
                <div className="flex gap-1.5" aria-hidden="true">
                  {Array.from({ length: b.sessions }, (_, i) => <span key={i} className="h-10 flex-1 max-w-24 lg:max-w-none bg-[var(--blue)] cut" />)}
                </div>
                <div className="lg:pr-5">
                  <p className="mt-4 text-[15px] font-semibold text-[var(--blue)]">{b.sessions === 1 ? '1 sesión' : `${b.sessions} sesiones`}</p>
                  <h4 className="mt-1 text-[19px] font-semibold leading-snug">{b.title}</h4>
                  <ul className="mt-3 space-y-2 text-[15px] leading-snug text-[var(--muted)]">{b.points.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-20 md:mt-28">
        <h3 className={h3}>{c.timeline.title}</h3>
        <ol className="mt-7 grid gap-y-8 lg:gap-x-1.5 lg:grid-cols-[var(--cols)]" style={{ ['--cols' as string]: c.timeline.spans.map((s) => `${s.months}fr`).join(' ') }}>
          {c.timeline.spans.map((s) => (
            <li key={s.when} className="min-w-0">
              <div className="flex gap-1" aria-hidden="true">
                {Array.from({ length: s.months }, (_, i) => <span key={i} className={`h-9 md:h-12 flex-1 lg:max-w-none ${s.tone === 'main' ? 'bg-[var(--blue)]' : 'bg-[var(--sky)]'}`} />)}
                {/* En móvil cada mes mide lo mismo en las dos filas */}
                {Array.from({ length: Math.max(0, Math.max(...c.timeline.spans.map((x) => x.months)) - s.months) }, (_, i) => <span key={`x${i}`} className="flex-1 lg:hidden" />)}
              </div>
              <p className="mt-4 text-[15px] font-semibold text-[var(--blue)]">{s.when}</p>
              <p className="mt-1 text-[19px] font-semibold leading-snug">{s.title}</p>
              <p className="mt-2 text-[17px] leading-relaxed text-[var(--muted)] max-w-[46ch] lg:pr-4">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="sr-only">{months} meses en total.</p>
        <p className="mt-7 text-[17px] leading-relaxed max-w-[60ch]">{c.timeline.after}</p>
      </div>

      <div className="mt-20 md:mt-28 grid lg:grid-cols-12 gap-x-8 gap-y-16">
        <div className="lg:col-span-6">
          <h3 className={h3}>Con qué trabajas</h3>
          <dl className="mt-7 space-y-6">
            {c.tools.map((g) => (
              <div key={g.group}>
                <dt className="text-[15px] font-semibold text-[var(--muted)]">{g.group}</dt>
                <dd className="mt-2.5">
                  <ul className="flex flex-wrap gap-1.5">
                    {g.items.map((t) => <li key={t} className="cut bg-[var(--paper)] text-[var(--paper-ink)] min-h-11 px-4 inline-flex items-center text-[15px] md:text-[17px] font-semibold">{t}</li>)}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:col-span-6">
          <h3 className={h3}>En qué puedes trabajar</h3>
          <p className="mt-3 text-[15px] text-[var(--muted)]">Salario bruto anual orientativo en el sector.</p>
          <ul className="mt-7 space-y-6">
            {CATALOG_ROLES.map((r) => (
              <li key={r.role}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-[17px] font-semibold">{r.role} <span className="block sm:inline text-[15px] font-normal text-[var(--muted)]">{r.focus}</span></p>
                  <p className="text-[17px] font-semibold tabular-nums whitespace-nowrap">{r.min}.000 a {r.max}.000 €</p>
                </div>
                <div className="mt-2 h-3 bg-[var(--ground-3)] relative" aria-hidden="true">
                  <span className="absolute inset-y-0 bg-[var(--blue)]" style={{ left: `${pct(r.min)}%`, width: `${pct(r.max) - pct(r.min)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <ProgramButton program={program} place={`catalogo-${program}`} className="btn-slab mt-14 min-h-14 text-[17px]">
        {program === 'online' ? ONLINE_OPEN ? 'Inscribirme al online' : 'Avísame cuando abra el online' : 'Inscribirme al presencial'}
      </ProgramButton>
    </>
  );
}
