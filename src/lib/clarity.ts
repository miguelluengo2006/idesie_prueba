/**
 * Microsoft Clarity: mapas de calor y grabaciones de sesión para ver cómo se usa la landing.
 * Solo se carga si hay ID y la persona ha aceptado las cookies de análisis (ver src/components/Clarity.tsx).
 *
 * El ID del proyecto (clarity.microsoft.com → Settings → Overview, unas 10 letras y números) va en
 * NEXT_PUBLIC_CLARITY_ID (Vercel → Settings → Environment Variables). Vacío = Clarity apagado.
 * Al ser NEXT_PUBLIC_, hay que volver a desplegar tras cambiarla.
 */
export const CLARITY_ID = (process.env.NEXT_PUBLIC_CLARITY_ID || '').trim();

/** Un ID de proyecto válido: evita inyectar en la URL del script cualquier cosa que no lo sea. */
export const isValidClarityId = (id: string) => /^[a-z0-9]{6,16}$/i.test(id);

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

declare global {
  interface Window {
    clarity?: ClarityFn;
  }
}

/** Instala el script oficial de Clarity una sola vez, ya con el consentimiento concedido. */
export function loadClarity(id: string) {
  if (typeof window === 'undefined' || window.clarity || !isValidClarityId(id)) return;
  const clarity: ClarityFn = (...args: unknown[]) => {
    (clarity.q = clarity.q || []).push(args);
  };
  window.clarity = clarity;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
  document.head.appendChild(script);
  // La persona ya aceptó las cookies de análisis (por eso se está cargando)
  window.clarity('consent');
}
