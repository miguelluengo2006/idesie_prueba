import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import JobBoardFrame from '@/components/jobs/JobBoardFrame';
import ApplyForm from '@/components/jobs/ApplyForm';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUUID } from '@/lib/validation';
import { JOB_BOARD_PATH, MODALITY_LABEL, OFFERS_PATH, isOfferVisible, offerFromRow, publicCompanyName } from '@/lib/jobBoard';
import { currentMember } from '@/lib/jobBoardServer';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Oferta · Bolsa de empleo', robots: { index: false, follow: false } };

/** Texto del CRM con saltos de línea: párrafos y listas con «-» o «•», sin HTML. */
function Rich({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 text-[#0d1522]/80 leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l)))
          return (
            <ul key={i} className="list-disc pl-5 space-y-1.5 marker:text-[#0063e6]">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^\s*[-•*]\s+/, '')}</li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </div>
  );
}

export default async function OfertaPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await currentMember();
  if (!session) redirect(JOB_BOARD_PATH);
  const { id } = await params;
  if (!isValidUUID(id)) notFound();
  const { data } = await supabaseAdmin.from('job_offers').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const o = offerFromRow(data);
  if (!isOfferVisible(o)) notFound();
  const { data: mine } = await supabaseAdmin.from('job_applications').select('id').eq('offer_id', id).eq('member_id', session.member.id).maybeSingle();

  const facts = [
    ['Ubicación', o.location],
    ['Modalidad', MODALITY_LABEL[o.modality]],
    ['Contrato', o.contract],
    ['Vacantes', o.vacancies > 1 ? String(o.vacancies) : ''],
    ['Salario', o.salary],
    ['Cierre', o.expiresAt ? new Date(o.expiresAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : ''],
  ].filter(([, v]) => v);

  return (
    <JobBoardFrame member={session.member}>
      <Link href={OFFERS_PATH} className="inline-flex items-center gap-2 text-sm text-[#0d1522]/65 hover:text-[#0a1f44]">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Todas las ofertas
      </Link>
      <div className="grid lg:grid-cols-[1fr_20rem] gap-8 mt-6">
        <article className="rounded-2xl bg-[#fff] p-6 md:p-10">
          <p className="text-sm font-semibold text-[#0063e6]">{publicCompanyName(o)}</p>
          <h1 className="font-kinetic font-bold text-2xl md:text-4xl text-[#0a1f44] mt-2 leading-tight">{o.title}</h1>
          {o.profiles.length > 0 && (
            <ul className="flex flex-wrap gap-2 mt-4" aria-label="Perfiles que buscan">
              {o.profiles.map((p) => (
                <li key={p} className="rounded-full bg-[#e9f0fc] text-[#0052cc] px-3 py-1 text-xs font-semibold">
                  {p}
                </li>
              ))}
            </ul>
          )}
          {o.description && (
            <section className="mt-8">
              <h2 className="font-kinetic font-bold text-lg text-[#0a1f44] mb-3">El puesto</h2>
              <Rich text={o.description} />
            </section>
          )}
          {o.requirements && (
            <section className="mt-8">
              <h2 className="font-kinetic font-bold text-lg text-[#0a1f44] mb-3">Qué buscan</h2>
              <Rich text={o.requirements} />
            </section>
          )}
        </article>
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <dl className="rounded-2xl bg-[#fff] p-6 space-y-3 text-sm">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0d1522]/50">{k}</dt>
                <dd className="text-[#0a1f44] mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-2xl bg-[#0a1f44] text-[#fff] p-6">
            {o.applyUrl ? (
              <>
                <p className="font-semibold">Inscríbete en la web de la empresa</p>
                <a href={o.applyUrl} target="_blank" rel="noopener noreferrer" className="btn btn-cta mt-4 w-full justify-center">
                  Ir a la oferta <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <p className="text-xs text-[#c9d9f0] mt-4">También puedes decirnos que te interesa y te ayudamos con la candidatura.</p>
              </>
            ) : (
              <p className="font-semibold">¿Te interesa? Avísanos y te ponemos en contacto con la empresa.</p>
            )}
            <ApplyForm offerId={o.id} alreadyApplied={!!mine} sharesWithCompany={o.source === 'empresa'} />
          </div>
        </aside>
      </div>
    </JobBoardFrame>
  );
}
