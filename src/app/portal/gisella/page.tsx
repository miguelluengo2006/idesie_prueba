'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, TriangleAlert } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import { LessonsPanel } from '@/components/portal/TomasLessons';
import { Page, Panel, Skeleton } from '@/components/portal/ui';
import type { GisellaConfig } from '@/lib/setter/config';
import { cn } from '@/lib/utils';

/** Todo lo que define a Gisella en una página: si funciona, cuándo escribe, qué puede hacer, qué aprende y su guion entero. */
export default function GisellaPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [cfg, setCfg] = useState<GisellaConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    crm<GisellaConfig>(token, '/api/setter/config').then(setCfg).catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar'));
  }, [token]);

  return (
    <Page
      title="Gisella"
      subtitle={cfg ? (cfg.active ? 'Activa: contesta el WhatsApp de admisiones' : 'Apagada: no contesta a nadie') : undefined}
      actions={<Link href="/portal/conversaciones" className="min-h-11 px-4 rounded-xl text-sm border border-[var(--portal-line-strong)] text-white/80 hover:text-white hover:bg-white/[0.06] inline-flex items-center">Conversaciones</Link>}
    >
      {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
      {!cfg ? (
        !error && <div className="grid gap-4"><Skeleton className="h-40" /><Skeleton className="h-56" /></div>
      ) : (
        <>
          <div className="grid gap-5 md:gap-6 lg:grid-cols-2 items-start">
            <Panel title="Qué está conectado">
              <ul className="divide-y divide-[var(--portal-line)]">
                {cfg.checks.map((c) => (
                  <li key={c.label} className="py-3 flex items-start gap-3">
                    {c.ok ? <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" aria-label="Funciona" /> : <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" aria-label="Falta" />}
                    <span className="min-w-0"><span className="block text-sm font-medium">{c.label}</span><span className={cn('block text-sm break-words', c.ok ? 'text-white/55' : 'text-amber-200/80')}>{c.detail}</span></span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Qué puede hacer sola">
              <ul className="space-y-2.5 text-sm text-white/80">
                {cfg.can.map((c) => <li key={c} className="flex gap-3"><Check className="w-4 h-4 mt-0.5 shrink-0 text-[var(--signal)]" aria-hidden="true" />{c}</li>)}
              </ul>
              <p className="mt-5 pt-4 border-t border-[var(--portal-line)] text-sm"><span className="text-white/55">Precio que da: </span>{cfg.price ? `online, ${cfg.price}` : 'ninguno'}. <Link href="/portal/products" className="underline underline-offset-4">Cambiar en Productos</Link></p>
            </Panel>
          </div>

          <Panel title="Cuándo escribe">
            <dl className="divide-y divide-[var(--portal-line)]">
              {cfg.timing.map((t) => (
                <div key={t.when} className="py-3 grid gap-1 md:grid-cols-[18rem_1fr] md:gap-6">
                  <dt className="text-sm font-medium">{t.when}</dt>
                  <dd className="text-sm text-white/70">{t.what}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <div className="grid gap-5 md:gap-6 lg:grid-cols-2 items-start">
            <Panel title="Lo que aprende">{token && <LessonsPanel token={token} />}</Panel>
            <Panel title="Enlaces que comparte">
              <ul className="divide-y divide-[var(--portal-line)]">
                {cfg.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="group py-3 flex items-start justify-between gap-3">
                      <span className="min-w-0"><span className="block text-sm font-medium">{l.what}</span><span className="block text-sm text-white/55 break-all">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</span></span>
                      <ExternalLink className="w-4 h-4 mt-0.5 shrink-0 text-white/40 group-hover:text-[var(--signal)]" aria-label="Se abre en otra pestaña" />
                    </a>
                  </li>
                ))}
                <li className="py-3 text-sm text-white/70">Y el enlace personal de cada lead para elegir, cambiar o cancelar su llamada.</li>
              </ul>
            </Panel>
          </div>

          <Panel title="Su guion completo">
            <p className="text-sm text-white/60">Son las instrucciones exactas con las que responde ahora mismo. Para cambiar algo concreto, enséñaselo en «Lo que aprende».</p>
            <div className="mt-3 divide-y divide-[var(--portal-line)]">
              {cfg.script.map((p) => (
                <details key={p.title}>
                  <summary className="min-h-12 flex items-center text-sm font-medium cursor-pointer">{p.title}</summary>
                  <p className="pb-5 text-sm leading-relaxed text-white/75 whitespace-pre-wrap break-words max-w-[85ch]">{p.body}</p>
                </details>
              ))}
            </div>
          </Panel>
        </>
      )}
    </Page>
  );
}
