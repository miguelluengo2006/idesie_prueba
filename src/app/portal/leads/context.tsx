'use client';

import { createContext, useContext } from 'react';
import type { Cohort, LeadStatus } from '@/lib/admissions';
import type { WaLast } from '@/lib/conversation';

export interface LeadAnswers {
  /** Videollamada de Google Meet de la llamada reservada */
  meet?: { event_id: string; url: string };
  needs?: string[];
  budget?: string;
  timeline?: string;
  /** Pack de Bienvenida form (landing): what the customer wants to promote */
  pack?: { id: string; website: string; product: string; runs_ads: string };
  /** Ad attribution captured by the landing (utm_source, utm_campaign, fbclid…) */
  utm?: Record<string, string>;
  /** De dónde llegó a la web y desde qué página lo pidió (src/lib/attribution.ts) */
  origin?: { referrer: string; landing: string; page: string };
  /** Compra pagada (precio con IVA incluido) */
  order?: {
    session_id: string;
    pack_id: string;
    pack_name: string;
    amount_eur: number;
    currency: string;
    mode: string;
    paid_at: string;
    livemode: boolean;
    customer_id?: string | null;
    subscription_id?: string | null;
    payment_intent_id?: string | null;
    invoice_id?: string | null;
    /** Importe reembolsado hasta ahora (la compra original no cambia) */
    refunded_eur?: number;
    /** Packs comprados con su cantidad y precio cobrado */
    items?: { pack_id: string; name: string; qty: number; unit_eur: number; total_eur: number }[];
  };
  /** Avisos que la agencia ha dejado al cliente (los ve en su cuenta) */
  notices?: { id: string; title: string; body: string; created_at: string; read_at?: string | null }[];
  /** Carrito sin pagar (posible compra) */
  /** Lo que Gisella ha averiguado por WhatsApp */
  setter?: Record<string, string>;
  /** Espera a que abra este programa */
  waitlist?: 'online';
  /** Cuándo dijo el equipo que a lo último no hacía falta contestar */
  wa_done?: string;
  cart?: { items: { pack_id: string; name: string; qty: number; unit_eur: number; total_eur: number }[]; total_eur: number };
}

export interface Lead {
  id: string;
  name: string;
  /** Empty for landing leads (WhatsApp-first form) */
  email: string;
  company: string | null;
  phone: string | null;
  message: string;
  status: LeadStatus;
  /** 'call' = a booked call (has call_at + answers); 'proposal' = free-text request */
  kind: 'proposal' | 'call';
  call_at: string | null;
  answers: LeadAnswers | null;
  /** 'website' (formulario de la web), 'landing' (landing de anuncios), 'facebook' (importado de Meta) o 'manual' */
  source: string;
  /** Convocatoria del máster a la que va (opcional) */
  cohort_id: string | null;
  notes: string | null;
  created_at: string;
  /** Último cambio (la etapa incluida): sirve para saber cuánto lleva en ella */
  updated_at?: string | null;
  /** Cuándo toca volver a contactar (la cola «Hoy» del panel) */
  next_action_at?: string | null;
  last_contact_at?: string | null;
  contact_attempts?: number;
  /** Quién lleva el WhatsApp: Gisella ('ai'), el equipo ('human') o nadie ('off') */
  setter_mode?: 'ai' | 'human' | 'off' | null;
  wa_last_inbound_at?: string | null;
  /** Último mensaje de WhatsApp y cuántos hay (los añade GET /api/leads) */
  wa_last?: WaLast | null;
  wa_count?: number;
}

interface LeadsContextValue {
  leads: Lead[];
  cohorts: Cohort[];
  loading: boolean;
  refetch: () => Promise<void>;
}

export const LeadsContext = createContext<LeadsContextValue>({
  leads: [],
  cohorts: [],
  loading: true,
  refetch: async () => {},
});

export function useLeadsContext() {
  return useContext(LeadsContext);
}

// ---- derived views shared by the dashboard, calls and requests pages ----

/**
 * Llamadas que siguen en la agenda: con hora reservada y sin marcar como hecha («Llamada», «Matriculado», «Pagado»)
 * ni descartada. Escribirle por WhatsApp o pasarle a seguimiento no la saca de la agenda.
 */
const PENDING_CALL_STATUSES = ['new', 'contacted', 'admission', 'followup'];
export function isPendingCall(l: Lead): boolean {
  return !!l.call_at && PENDING_CALL_STATUSES.includes(l.status);
}

export function upcomingCalls(leads: Lead[], now: number = Date.now()): Lead[] {
  // Keep a call listed until 30 min after it starts, so "in progress" calls don't vanish.
  // En «Llamada» también cuenta si aún no ha llegado la hora (la etapa es «agendada o hecha»).
  return leads
    .filter((l) => (isPendingCall(l) || (l.status === 'call' && !!l.call_at)) && new Date(l.call_at!).getTime() + 30 * 60000 >= now)
    .sort((a, b) => new Date(a.call_at!).getTime() - new Date(b.call_at!).getTime());
}

/** New requests that still need a first reply (calls, including those booked after a form, are tracked on their own page). */
export function newRequests(leads: Lead[]): Lead[] {
  return leads.filter((l) => !l.call_at && l.status === 'new');
}
