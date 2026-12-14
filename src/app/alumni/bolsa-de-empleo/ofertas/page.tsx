import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Briefcase, MapPin } from 'lucide-react';
import JobBoardFrame from '@/components/jobs/JobBoardFrame';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { JOB_BOARD_PATH, MODALITY_LABEL, OFFERS_PATH, isOfferVisible, offerFromRow, publicCompanyName } from '@/lib/jobBoard';
import { currentMember } from '@/lib/jobBoardServer';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Ofertas · Bolsa de empleo', robots: { index: false, follow: false } };

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '');

export default async function OfertasPage() {
  const session = await currentMember();
  if (!session) redirect(JOB_BOARD_PATH);

  const [{ data }, { data: mine }] = await Promise.all([
    supabaseAdmin.from('job_offers').select('*').eq('status', 'published').order('published_at', { ascending: false }).limit(200),
    supabaseAdmin.from('job_applications').select('offer_id').eq('member_id', session.member.id),
  ]);
  const offers = (data || []).map(offerFromRow).filter((o) => isOfferVisible(o));
  const applied = new Set((mine || []).map((a) => a.offer_id));

  return (
    <JobBoardFrame member={session.member}>
      <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#0063e6]">Ofertas activas</p>
      <h1 className="font-kinetic font-bold text-3xl md:text-5xl text-[#0a1f44] mt-3">Tu próximo proyecto empieza aquí</h1>
      <p className="text-[#0d1522]/70 mt-3 max-w-2xl">Ofertas de empresas del sector, revisadas por IDESIE y reservadas para alumnos y alumni.</p>

      {offers.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-[#fff] p-8 text-center">
          <Briefcase className="w-8 h-8 mx-auto text-[#0063e6]" aria-hidden="true" />
          <p className="font-semibold text-[#0a1f44] mt-4">Ahora mismo no hay ofertas abiertas</p>
          <p className="text-sm text-[#0d1522]/65 mt-1">Publicamos nuevas en cuanto las empresas nos las envían. Vuelve pronto.</p>
        </div>
      ) : (
        <ul className="mt-10 grid gap-3">
          {offers.map((o) => (
            <li key={o.id}>
              <Link
                href={`${OFFERS_PATH}/${o.id}`}
                className="group flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 rounded-2xl bg-[#fff] p-5 md:p-6 ring-1 ring-transparent hover:ring-[#0063e6] transition-shadow"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0063e6]">{publicCompanyName(o)}</p>
                  <h2 className="font-kinetic font-bold text-lg md:text-xl text-[#0a1f44] mt-1 leading-snug">{o.title}</h2>
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#0d1522]/65 mt-2">
                    {o.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-4 h-4" aria-hidden="true" /> {o.location}
                      </span>
                    )}
                    <span>{MODALITY_LABEL[o.modality]}</span>
                    {o.contract && <span>{o.contract}</span>}
                    {o.publishedAt && <span>Publicada el {fmtDate(o.publishedAt)}</span>}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {applied.has(o.id) && <span className="rounded-full bg-[#d4f3dc] text-[#116a2c] px-3 py-1 text-xs font-semibold">Te interesa</span>}
                  <ArrowRight className="w-5 h-5 text-[#0063e6] transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </JobBoardFrame>
  );
}
