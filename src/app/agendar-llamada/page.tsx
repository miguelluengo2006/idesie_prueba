import type { Metadata } from 'next';
import { SubPageShell } from '@/components/home/SubPage';
import DirectBooking from '@/components/booking/DirectBooking';
import { CONTACT } from '@/lib/bim';
import { OG_IMAGES } from '@/lib/seo';

const TITLE = 'Agenda una llamada con admisiones';
const DESCRIPTION = 'Elige día y hora en el horario de tu país para una llamada de 30 minutos con admisiones de IDESIE. Sin compromiso.';

export const metadata: Metadata = {
  alternates: { canonical: '/agendar-llamada' },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: 'website', siteName: CONTACT.name, locale: 'es_ES', images: OG_IMAGES },
  twitter: { card: 'summary_large_image', images: ['/og-idesie.png'], title: TITLE, description: DESCRIPTION },
};

// Enlace para compartir (WhatsApp, emails, redes, firma): www.idesie.com/agendar-llamada
export default async function AgendarLlamadaPage({ searchParams }: { searchParams: Promise<{ interes?: string }> }) {
  // ?interes=Máster BIM: llega desde los botones de cada programa y se guarda con el lead
  const { interes } = await searchParams;
  const interest = typeof interes === 'string' ? interes.replace(/[<>]/g, '').trim().slice(0, 120) || undefined : undefined;
  return (
    <SubPageShell>
      <section className="field-tint px-4 md:px-6 pt-28 md:pt-40 pb-20 md:pb-28 min-h-[80svh]">
        <div className="max-w-2xl mx-auto">
          <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">Admisiones IDESIE</p>
          <h1 className="mt-4 font-kinetic font-bold text-3xl md:text-5xl leading-[1.1] text-[#0a1f44]">Agenda una llamada</h1>
          <p className="mt-4 mb-8 text-[17px] leading-relaxed text-[#0d1522]/75">
            30 minutos con admisiones para conocer tu perfil y resolver tus dudas sobre programas, horarios, prácticas o título. Sin compromiso:
            te llamamos nosotros a la hora que elijas, en el horario de tu país.
          </p>
          <DirectBooking source="agendar-llamada" interest={interest} />
        </div>
      </section>
    </SubPageShell>
  );
}
