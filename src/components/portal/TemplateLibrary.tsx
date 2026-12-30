'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { crm } from '@/components/portal/crmApi';
import { cn } from '@/lib/utils';
import { LIBRARY, libraryPreview, type LibraryStatus } from '@/lib/waLibrary';

interface State { error: string | null; templates: { name: string; status: LibraryStatus; reason: string | null }[] }
const STATUS: Record<LibraryStatus, string> = { approved: 'Lista para usar', pending: 'Meta la está revisando', rejected: 'Meta la ha rechazado', paused: 'Meta la ha parado', none: 'Sin pedir' };

/** Las plantillas preparadas para cada situación: se leen, se piden a Meta y se ve cómo va cada una. */
export default function TemplateLibrary({ token }: { token: string }) {
  const [data, setData] = useState<State | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await crm<State>(token, '/api/gisella/templates')); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se han podido cargar.'); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const of = (name: string) => data?.templates.find((t) => t.name === name);
  const missing = LIBRARY.filter((t) => of(t.name)?.status === 'none').map((t) => t.name);
  const ask = async (names: string[], key: string) => {
    setBusy(key);
    setMsg('');
    setError('');
    try {
      const r = await crm<State & { asked: string[]; failed: { name: string; error: string }[] }>(token, '/api/gisella/templates', { method: 'POST', body: { names } });
      setData({ error: r.error, templates: r.templates });
      if (r.asked.length) setMsg(`${r.asked.length === 1 ? 'Pedida 1 plantilla' : `Pedidas ${r.asked.length} plantillas`} a Meta. Podrás usarlas cuando las apruebe.`);
      if (r.failed.length) setError([...new Set(r.failed.map((f) => f.error))].join(' '));
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido pedir.'); }
    finally { setBusy(''); }
  };

  return (
    <div className="text-sm">
      <p className="text-white/65 max-w-3xl">Una para cada situación, con el nombre, el día o el máster de cada persona ya puestos. Meta tiene que aprobarlas antes de poder usarlas. Pedirlas es gratis; se paga cada envío.</p>
      {data?.error && <p className="mt-3 font-medium">No podemos ver cómo están en Meta: {data.error}. Puedes copiar los textos y crearlas en WhatsApp Manager con el mismo nombre.</p>}
      {data && !data.error && missing.length > 0 && <button type="button" disabled={!!busy} onClick={() => ask(missing, 'all')} className="mt-4 h-11 px-5 rounded-full portal-cta text-[15px] cursor-pointer disabled:opacity-40">{busy === 'all' ? 'Pidiendo…' : missing.length === LIBRARY.length ? `Pedir las ${missing.length} a Meta` : `Pedir a Meta ${missing.length === 1 ? 'la que falta' : `las ${missing.length} que faltan`}`}</button>}
      <p role="status" className="mt-3 font-medium empty:hidden">{msg}</p>
      {error && <p role="alert" className="mt-3 text-[var(--danger)]">{error}</p>}
      {[...new Set(LIBRARY.map((t) => t.group))].map((g) => (
        <section key={g} className="mt-6">
          <h3 className="font-semibold text-base">{g}</h3>
          <ul className="mt-2 divide-y divide-[var(--portal-line)] border-y border-[var(--portal-line)]">
            {LIBRARY.filter((t) => t.group === g).map((t) => {
              const s = of(t.name);
              return (
                <li key={t.name}>
                  <details className="group">
                    <summary className="py-3 min-h-14 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 cursor-pointer">
                      <span><span className="block font-semibold">{t.label}</span><span className="block text-white/65">{t.when}</span></span>
                      {s && !data?.error && <span className={cn('font-medium', s.status === 'approved' ? 'text-[var(--signal)]' : s.status === 'rejected' || s.status === 'paused' ? 'text-[var(--danger)]' : 'text-white/65')}>{STATUS[s.status]}</span>}
                    </summary>
                    <div className="pb-4 grid gap-3 max-w-2xl">
                      <p className="rounded-2xl bg-[var(--portal-surface-3)] px-5 py-4 text-[15px] leading-relaxed">{libraryPreview(t)}{t.button && <span className="block mt-3 font-medium text-[var(--signal)]">{t.button.text}</span>}</p>
                      <p className="text-white/65">{t.category === 'MARKETING' ? 'De marketing: Meta la cobra más cara.' : 'De servicio.'} En Meta se llama <span className="font-mono break-all">{t.name}</span>.{s?.reason ? ` Motivo del rechazo: ${s.reason}.` : ''}</p>
                      <div className="flex flex-wrap gap-2">
                        {s?.status === 'none' && !data?.error && <button type="button" disabled={!!busy} onClick={() => ask([t.name], t.name)} className="pn-btn-ghost !h-11">{busy === t.name ? 'Pidiendo…' : 'Pedir solo esta'}</button>}
                        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(t.body); setMsg(`Texto de «${t.label}» copiado.`); } catch { setError('No se ha podido copiar.'); } }} className="pn-btn-ghost !h-11"><Copy className="w-4 h-4" aria-hidden="true" /> Copiar texto</button>
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
