'use client';

import { useEffect } from 'react';
import { captureAttribution } from '@/lib/attribution';

/** Apunta, durante la visita, de dónde llegó la persona; los formularios lo adjuntan (ver src/lib/attribution.ts). */
export default function AttributionCapture() {
  useEffect(() => captureAttribution(), []);
  return null;
}
