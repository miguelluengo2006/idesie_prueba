import type { Metadata } from 'next';
import Link from 'next/link';
import { SubPageShell } from '@/components/home/SubPage';
import ManageCall from '@/components/booking/ManageCall';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { validLeadToken } from '@/lib/metaCapi';
import { BOOKING_TZ, countryByCode, countryShortName, isValidTz } from '@/lib/booking';

export const metadata: Metadata = {
  title: 'Tu llamada con admisiones · IDESIE',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export const dynamic = 'force-dynamic';

const safeUrl = (u: unknown) => (typeof u === 'string' && u.startsWith('https://calendly.com/') ? u : null);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Enlace personal de los emails: ver, reservar, cambiar o cancelar la llamada. Sin la firma no enseña nada.
export default async function LlamadaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const { t } = await searchParams;
  const ok = UUID_RE.test(id) && validLeadToken(id, t);
  const { data: lead } = ok
    ? await supabaseAdmin.from('leads').select('id, name, phone, status, call_at, answers').eq('id', id).maybeSingle()
    : { data: null };

  const tz = isValidTz(lead?.answers?.booking?.tz) ? lead!.answers.booking.tz : null;
  const country = countryByCode(lead?.answers?.booking?.country);

  return (
    <SubPageShell>
      <section className="field-tint px-4 md:px-6 pt-28 md:pt-40 pb-20 md:pb-28 min-h-[70svh]">
        <div className="max-w-2xl mx-auto">
          <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">Admisiones IDESIE</p>
          {!lead ? (
            <div className="mt-4">
              <h1 className="font-kinetic font-bold text-3xl md:text-4xl text-[#0a1f44]">Este enlace no es válido</h1>
              <p className="mt-4 text-[#0d1522]/75 leading-relaxed">
                Puede que esté incompleto. Abre el enlace directamente desde el email que te enviamos o{' '}
                <Link href="/contacto" className="link-inline">escríbenos</Link> y te ayudamos.
              </p>
            </div>
          ) : (
            <ManageCall
              leadId={lead.id}
              token={t!}
              name={lead.name}
              phone={lead.phone}
              closed={lead.status === 'lost'}
              initialAt={lead.call_at}
              initialTz={tz || BOOKING_TZ}
              initialCountryName={countryShortName(country)}
              calendly={lead.answers?.calendly ? { reschedule_url: safeUrl(lead.answers.calendly.reschedule_url), cancel_url: safeUrl(lead.answers.calendly.cancel_url) } : null}
            />
          )}
        </div>
      </section>
    </SubPageShell>
  );
}
