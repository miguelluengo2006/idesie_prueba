import { Building2, ChevronDown, Download, MonitorPlay } from 'lucide-react';
import type { StudentMaster } from '@/lib/studentMaster';

/** «Mi máster»: qué va a estudiar, cómo es su modalidad y los PDF para descargar. */
export default function StudentMasterView({ master: m, startsAt }: { master: StudentMaster; startsAt: string | null }) {
  const online = m.mode === 'Online';
  const Icon = online ? MonitorPlay : Building2;
  const total = m.timeline.spans.reduce((n, s) => n + s.months, 0);
  const facts = startsAt ? [{ label: 'Empieza', value: startsAt }, ...m.facts] : m.facts;
  return (
    <>
      <section aria-labelledby="master" className="field-navy">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-9 md:py-12">
          <p className="inline-flex items-center gap-2.5 rounded-full bg-[#fff] text-[#0a1f44] pl-3 pr-4 min-h-10 font-semibold"><Icon className="w-5 h-5 text-[#0063e6]" aria-hidden="true" /> Modalidad {online ? 'online' : 'presencial'}</p>
          <h1 id="master" className="font-kinetic font-bold text-[2rem] leading-[1.1] md:text-5xl mt-5 text-balance max-w-3xl">{m.name}</h1>
          <p className="text-[#c9d9f0] text-lg leading-relaxed mt-4 max-w-2xl">{m.lead}</p>
          {m.files.length > 0 && (
            <div className="mt-7 flex flex-wrap gap-3">
              {m.files.map((f, i) => (
                <a key={f.href} href={f.href} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-3 rounded-2xl px-5 py-2.5 min-h-[52px] transition-colors ${i === 0 ? 'bg-[#0063e6] text-[#fff] hover:bg-[#0052cc]' : 'ring-1 ring-[#fff]/35 hover:bg-[#fff]/10'}`}>
                  <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span><span className="block font-semibold leading-tight">{f.label}</span><span className="block text-sm opacity-85">{f.detail}</span></span>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 md:px-6 py-9 md:py-14 grid gap-12 md:gap-16">
        <section aria-labelledby="modalidad">
          <h2 id="modalidad" className="font-kinetic font-bold text-2xl md:text-3xl text-[#0a1f44]">Cómo es {online ? 'el máster online' : 'el máster presencial'}</h2>
          <dl className="mt-5 grid sm:grid-cols-2 gap-x-12">
            {facts.map((f) => (
              <div key={f.label} className="py-4 border-t border-[#0a1f44]/12">
                <dt className="text-sm text-[#0d1522]/70">{f.label}</dt>
                <dd className="font-semibold text-[#0a1f44] text-lg leading-snug mt-0.5">{f.value}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-8 font-semibold text-[#0a1f44]">Tu calendario: {m.timeline.title}</h3>
          <ol className="mt-3 grid gap-3 md:gap-1.5 md:[grid-template-columns:var(--cols)]" style={{ '--cols': m.timeline.spans.map((s) => `minmax(0,${s.months}fr)`).join(' ') } as React.CSSProperties}>
            {m.timeline.spans.map((s) => (
              <li key={s.when} className={`rounded-2xl p-5 ${s.tone === 'main' ? 'bg-[#0a1f44] text-[#fff]' : 'bg-[#d3e3fb] text-[#0a1f44]'}`}>
                <p className="text-sm opacity-85">{s.when}<span className="sr-only"> de {total}</span></p>
                <p className="font-kinetic font-bold text-xl mt-1">{s.title}</p>
                <p className="mt-1.5 leading-relaxed">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="modulos">
          <h2 id="modulos" className="font-kinetic font-bold text-2xl md:text-3xl text-[#0a1f44]">Lo que vas a estudiar</h2>
          <p className="text-[#0d1522]/75 mt-2">{m.modules.length} módulos. Abre cada uno para ver su contenido.</p>
          <ol className="mt-5 rounded-2xl bg-[#fff] overflow-hidden divide-y divide-[#0a1f44]/10">
            {m.modules.map((x, i) => (
              <li key={x.title}>
                <details className="group" open={i === 0}>
                  <summary className="flex items-center gap-4 px-4 sm:px-6 py-4 min-h-16 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-[#f5f8fe]">
                    <span aria-hidden="true" className="w-7 shrink-0 font-kinetic font-bold text-lg text-[#0063e6] tabular-nums">{i + 1}</span>
                    <span className="flex-1 min-w-0"><span className="block font-semibold text-lg leading-snug text-[#0a1f44]">{x.title}</span><span className="block text-[#0d1522]/75">{x.tagline}</span></span>
                    <ChevronDown className="w-5 h-5 shrink-0 text-[#0a1f44] transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <div className="px-4 sm:px-6 pb-6 pl-[3.75rem] sm:pl-[4.25rem]">
                    <ul className="list-disc pl-5 grid sm:grid-cols-2 gap-x-10 gap-y-1.5 text-[#0d1522]/85 marker:text-[#0063e6]">{x.points.map((p) => <li key={p}>{p}</li>)}</ul>
                    {x.ai && <p className="mt-4 rounded-xl bg-[#eef3fc] px-4 py-3 text-[#0a1f44]"><b>Con IA:</b> {x.ai}</p>}
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>

        <div className={`grid gap-12 ${m.tools.length ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
          {m.tools.length > 0 && (
            <section aria-labelledby="herramientas">
              <h2 id="herramientas" className="font-kinetic font-bold text-2xl text-[#0a1f44]">Las herramientas que vas a usar</h2>
              <dl className="mt-4">
                {m.tools.map((t) => (
                  <div key={t.group} className="py-3.5 border-t border-[#0a1f44]/12 sm:grid sm:grid-cols-[200px_1fr] gap-5">
                    <dt className="font-semibold text-[#0a1f44]">{t.group}</dt>
                    <dd className="text-[#0d1522]/80">{t.items.join(', ')}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section aria-labelledby="titulo">
            <h2 id="titulo" className="font-kinetic font-bold text-2xl text-[#0a1f44]">El título que obtienes</h2>
            <p className="mt-4 text-[#0d1522]/80 leading-relaxed max-w-2xl">{m.certification}</p>
          </section>
        </div>
      </div>
    </>
  );
}
