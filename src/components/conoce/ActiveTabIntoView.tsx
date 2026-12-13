'use client';

import { useEffect } from 'react';

/** En móvil las pestañas se desplazan en horizontal: centra la del apartado actual para que se vea al entrar. */
export default function ActiveTabIntoView({ listId }: { listId: string }) {
  useEffect(() => {
    const list = document.getElementById(listId);
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
  }, [listId]);
  return null;
}
