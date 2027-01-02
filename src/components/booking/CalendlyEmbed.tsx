'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { BookedCall } from '@/components/booking/CallScheduler';
import { metaMatchData } from '@/lib/metaPixel';

const ORIGIN = 'https://calendly.com';

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
  } catch {
    return 'Europe/Madrid';
  }
}

/**
 * Reserva de la llamada con el widget de Calendly. Si Calendly aún no está conectado (sin token en Vercel),
 * enseña `fallback`: el calendario propio de la web, para que nunca se quede sin forma de reservar.
 * Al reservar, avisa al servidor para que la llamada entre en el CRM al momento.
 */
export default function CalendlyEmbed({
  leadId,
  token,
  source,
  campaign,
  onBooked,
  fallback,
  tone = 'light',
}: {
  leadId?: string;
  token?: string;
  source: string;
  campaign?: string | null;
  /** `leadId`: el de la ficha, para que la conversión del navegador y la del servidor cuenten como una */
  onBooked?: (b: BookedCall & { leadId: string | null }) => void;
  fallback: ReactNode;
  /** Sobre fondo azul el texto de carga va en blanco */
  tone?: 'light' | 'blue';
}) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [height, setHeight] = useState(700);
  const done = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams({ source, ...(campaign ? { campaign } : {}), ...(leadId && token ? { id: leadId, t: token } : {}) });
    let alive = true;
    fetch(`/api/public/calendly?${q}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { url: null }))
      .then((d) => alive && setUrl(typeof d?.url === 'string' && d.url.startsWith(`${ORIGIN}/`) ? d.url : null))
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [leadId, token, source, campaign]);

  useEffect(() => {
    if (!url) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || typeof e.data?.event !== 'string') return;
      if (e.data.event === 'calendly.page_height') {
        const h = parseInt(String(e.data.payload?.height || ''), 10);
        if (h > 300 && h < 2000) setHeight(h);
      }
      if (e.data.event === 'calendly.event_scheduled' && !done.current) {
        done.current = true;
        const invitee = String(e.data.payload?.invitee?.uri || '');
        fetch('/api/public/calendly', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invitee, ...metaMatchData() }),
        })
          .then((r) => r.json().catch(() => ({})))
          .then((d) => {
            if (typeof d?.at === 'string') onBooked?.({ at: d.at, tz: browserTz(), countryName: null, mode: d.mode === 'moved' ? 'moved' : 'booked', leadId: typeof d.leadId === 'string' ? d.leadId : null });
          })
          .catch(() => undefined);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [url, onBooked]);

  if (url === undefined) {
    return (
      <p role="status" className={`flex items-center gap-2 py-10 justify-center text-[15px] ${tone === 'blue' ? 'text-white' : 'text-[#0d1522]/70'}`}>
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Cargando el calendario…
      </p>
    );
  }
  if (!url) return <>{fallback}</>;
  return (
    <iframe
      src={url}
      title="Reserva tu llamada con admisiones"
      className="block w-full rounded-2xl bg-white"
      style={{ height, border: 0 }}
      loading="lazy"
    />
  );
}
