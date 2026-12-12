import type { Metadata } from 'next';
import { CONTACT } from '@/lib/bim';
import { OG_IMAGES } from '@/lib/seo';

/** Apartados de «Conoce IDESIE», en el orden en que aparecen en la página principal y en la barra de navegación. */
export interface ConoceSection {
  slug: string;
  href: string;
  label: string;
  title: string;
  text: string;
}

export const CONOCE_BASE = '/conoce-idesie';

export const CONOCE_SECTIONS: ConoceSection[] = [
  {
    slug: 'mision-vision-valores',
    href: `${CONOCE_BASE}/mision-vision-valores`,
    label: 'Misión, visión y valores',
    title: 'Misión, visión y valores',
    text: 'Para qué existimos, hacia dónde vamos y los principios con los que formamos a ingenieros y arquitectos.',
  },
  {
    slug: 'transparencia',
    href: `${CONOCE_BASE}/transparencia`,
    label: 'Transparencia',
    title: 'Portal de transparencia',
    text: 'Información institucional, organizativa y de interés para el alumnado, conforme a la normativa de transparencia.',
  },
  {
    slug: 'ia',
    href: `${CONOCE_BASE}/ia`,
    label: 'IA en IDESIE',
    title: 'IA en IDESIE',
    text: 'Cómo integramos la inteligencia artificial en la formación, la práctica profesional y el criterio de nuestros alumnos.',
  },
  {
    slug: 'diversidad',
    href: `${CONOCE_BASE}/diversidad`,
    label: 'Diversidad',
    title: 'Diversidad en IDESIE',
    text: 'Una comunidad abierta y respetuosa, en la que cada trayectoria profesional suma.',
  },
  {
    slug: 'sostenibilidad',
    href: `${CONOCE_BASE}/sostenibilidad`,
    label: 'Sostenibilidad',
    title: 'Sostenibilidad en IDESIE',
    text: 'Personas, planeta y propósito: el papel de la tecnología en una construcción más responsable.',
  },
];

/** Metadatos comunes de las páginas de «Conoce IDESIE». */
export function conoceMetadata(path: string, title: string, description: string): Metadata {
  return {
    alternates: { canonical: path },
    title,
    description,
    openGraph: { title, description, type: 'website', siteName: CONTACT.name, locale: 'es_ES', images: OG_IMAGES },
    twitter: { card: 'summary_large_image', images: ['/og-idesie.png'], title, description },
  };
}
