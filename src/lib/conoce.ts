/**
 * Apartados de «Conoce IDESIE». Los usan las pestañas de la sección, el desplegable del menú y el sitemap,
 * así que añadir o renombrar un apartado se hace solo aquí.
 */
export interface ConoceSection {
  href: string;
  /** Nombre completo (menú y tarjetas) */
  label: string;
  /** Nombre corto (pestañas) */
  short: string;
}

export const CONOCE_SECTIONS: ConoceSection[] = [
  { href: '/conoce-idesie', label: 'Quiénes somos', short: 'Conoce IDESIE' },
  { href: '/conoce-idesie/mision-vision-valores', label: 'Misión, visión y valores', short: 'Misión, visión y valores' },
  { href: '/conoce-idesie/transparencia', label: 'Portal de transparencia', short: 'Transparencia' },
  { href: '/conoce-idesie/ia', label: 'IA en IDESIE', short: 'IA en IDESIE' },
  { href: '/conoce-idesie/diversidad', label: 'Diversidad en IDESIE', short: 'Diversidad' },
  { href: '/conoce-idesie/sostenibilidad', label: 'Sostenibilidad en IDESIE', short: 'Sostenibilidad' },
];

/** Documentos que se descargan desde el portal de transparencia (están en /public/transparencia). */
export const TRANSPARENCY_DOCS = {
  reclamaciones: '/transparencia/hoja-de-reclamaciones-comunidad-de-madrid.pdf',
  contratoEnsenanza: '/transparencia/modelo-contrato-de-ensenanza.pdf',
  codigoEtico: '/transparencia/codigo-etico-normas-de-funcionamiento.pdf',
  confidencialidad: '/transparencia/modelo-acuerdo-de-confidencialidad.pdf',
} as const;
