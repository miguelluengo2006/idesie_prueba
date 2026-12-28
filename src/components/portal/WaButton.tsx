'use client';

import Link from 'next/link';
import { whatsappUrl } from '@/components/portal/leadMeta';
import { WA_API, canReplyInCrm } from '@/lib/conversation';

/** Escribir a alguien: el chat del CRM si se le puede contestar desde ahí; si no, WhatsApp en tu móvil u ordenador. */
export default function WaButton({ lead, leadId, phone, name, className, children, onOpen }: { lead?: { wa_last_inbound_at?: string | null }; leadId?: string | null; phone: string | null | undefined; name: string; className?: string; children: React.ReactNode; onOpen?: () => void }) {
  if (leadId && (lead ? canReplyInCrm(lead) : WA_API)) return <Link href={`/portal/conversaciones?lead=${leadId}`} aria-label={`WhatsApp con ${name}`} className={className}>{children}</Link>;
  const url = whatsappUrl(phone);
  if (!url) return null;
  return <a href={url} target="_blank" rel="noreferrer" onClick={onOpen} aria-label={`WhatsApp con ${name}`} className={className}>{children}</a>;
}
