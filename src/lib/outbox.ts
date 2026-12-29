/** «Por enviar»: mensajes que prepara el CRM y que solo salen cuando alguien del equipo pulsa «Enviar». */
export type LeadKind = 'reminder' | 'followup' | 'first' | 'missed';
export type OutboxKind = LeadKind | 'docs' | 'quota';
export type ChannelId = 'wa' | 'email' | 'phone' | 'template' | 'template_meet';

export interface OutboxChannel {
  id: ChannelId;
  label: string;
  note: string;
}

export interface OutboxItem {
  /** «tipo:id» */
  id: string;
  kind: OutboxKind;
  name: string;
  leadId: string | null;
  /** Por qué toca, en una frase */
  why: string;
  /** Algo que conviene saber antes de enviar (en su país es de noche…) */
  warn: string | null;
  subject: string;
  text: string;
  /** Las gratis primero: la primera es la que sale elegida. Vacío si no hay forma de escribirle. */
  channels: OutboxChannel[];
  /** Enlace para abrirlo en el WhatsApp de quien envía (sin el texto) */
  waUrl: string | null;
  /** Cambia si ya se le ha enviado o ha escrito mientras tanto: evita mandar dos veces lo mismo */
  rev: string;
}

export const KIND_LABEL: Record<OutboxKind, string> = {
  reminder: 'Recordatorio de la llamada',
  followup: 'Seguimiento',
  first: 'Primer mensaje',
  missed: 'No contestó a la llamada',
  docs: 'Documentos que faltan',
  quota: 'Aviso de cuota',
};
export const LEAD_KINDS: LeadKind[] = ['reminder', 'followup', 'first', 'missed'];
/** Las plantillas las cobra Meta y su texto no se puede cambiar. */
export const isTemplate = (c: ChannelId) => c === 'template' || c === 'template_meet';
