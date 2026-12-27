import type { NextRequest } from 'next/server';

/** Origen público fijo para el redirect de Google (tiene que coincidir con el registrado en Google Cloud). */
export function googleSite(req: NextRequest): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
}
