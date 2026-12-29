import { Briefcase, CalendarDays, GraduationCap, ListTodo, Mail, MessagesSquare, Settings, ShieldCheck, ShoppingBag, Users, type LucideIcon } from 'lucide-react';

import { WA_API } from '@/lib/conversation';

/**
 * El mapa del CRM en un solo sitio: lo usan la barra de arriba, las pestañas de cada sección, la barra del móvil
 * y el buscador. Las cinco secciones siguen el camino de una persona: qué hago hoy → leads → llamada → chat → alumno.
 */
export interface NavPage {
  label: string;
  href: string;
}
export interface NavSection {
  id: string;
  label: string;
  icon: LucideIcon;
  /** La primera es la que se abre al pulsar la sección; con más de una salen como pestañas */
  pages: NavPage[];
}

export const MAIN_SECTIONS: NavSection[] = [
  { id: 'hoy', label: 'Hoy', icon: ListTodo, pages: [{ label: 'Hoy', href: '/portal' }] },
  { id: 'leads', label: 'Leads', icon: Users, pages: [{ label: 'Leads', href: '/portal/leads' }] },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays, pages: [{ label: 'Llamadas', href: '/portal/calls' }, { label: 'Mi horario', href: '/portal/calls/horario' }] },
  { id: 'chats', label: 'Chats', icon: MessagesSquare, pages: [{ label: 'Conversaciones', href: '/portal/conversaciones' }, { label: 'Ajustes de Gisella', href: '/portal/gisella' }] },
  { id: 'alumnos', label: 'Alumnos', icon: GraduationCap, pages: [{ label: 'Alumnos', href: '/portal/solicitudes' }, { label: 'Cuotas', href: '/portal/cuotas' }, { label: 'Pedidos', href: '/portal/orders' }] },
];

/** Lo que se usa de vez en cuando: dentro del menú, fuera de la barra. */
export const MORE_SECTIONS: NavSection[] = [
  { id: 'emails', label: 'Contactos y emails', icon: Mail, pages: [{ label: 'Contactos', href: '/portal/contacts' }, { label: 'Campañas de email', href: '/portal/campaigns' }] },
  { id: 'tienda', label: 'Precios y cupones', icon: ShoppingBag, pages: [{ label: 'Productos y precios', href: '/portal/products' }, { label: 'Cupones', href: '/portal/coupons' }] },
  { id: 'empleo', label: 'Bolsa de empleo', icon: Briefcase, pages: [{ label: 'Bolsa de empleo', href: '/portal/jobs' }] },
  { id: 'seguridad', label: 'Seguridad', icon: ShieldCheck, pages: [{ label: 'Seguridad', href: '/portal/security' }] },
  { id: 'ajustes', label: 'Ajustes', icon: Settings, pages: [{ label: 'Ajustes', href: '/portal/settings' }] },
];

if (!WA_API) {
  // El WhatsApp está en el móvil: los chats del CRM quedan como historial, en el menú «Más»
  MORE_SECTIONS.unshift({ ...MAIN_SECTIONS.splice(3, 1)[0], label: 'Historial de WhatsApp' });
}

export const ALL_SECTIONS = [...MAIN_SECTIONS, ...MORE_SECTIONS];

/** Sección y pestaña de una ruta: gana la dirección más larga que encaje («/portal/calls/horario» antes que «/portal/calls»). */
export function locate(pathname: string | null | undefined): { section: NavSection; page: NavPage } | null {
  if (!pathname) return null;
  let best: { section: NavSection; page: NavPage } | null = null;
  for (const section of ALL_SECTIONS) {
    for (const page of section.pages) {
      const hit = pathname === page.href || (page.href !== '/portal' && pathname.startsWith(`${page.href}/`));
      if (hit && (!best || page.href.length > best.page.href.length)) best = { section, page };
    }
  }
  return best;
}
