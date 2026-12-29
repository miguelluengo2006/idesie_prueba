/** «24 de octubre de 2026» a partir de una fecha ISO. Sin «use client»: lo usan páginas de servidor y componentes. */
export const dateLabel = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
