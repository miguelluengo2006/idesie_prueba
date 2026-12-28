'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Plus, RefreshCw, X } from 'lucide-react';
import Modal from '@/components/portal/Modal';
import type { Lesson } from '@/lib/setter/lessons';

/** Lo que Gisella propone mejorar tras repasar sus conversaciones, lo que ya aplica y un campo para enseñarle algo. */
export default function TomasLessons({ token, onClose }: { token: string; onClose: () => void }) {
  return (
    <Modal title="Lo que aprende Gisella" onClose={onClose} wide>
      <LessonsPanel token={token} />
    </Modal>
  );
}

export function LessonsPanel({ token }: { token: string }) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async (path: string, method: string, body?: unknown) => {
      const res = await fetch(`/api/setter/lessons${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Algo ha fallado. Inténtalo otra vez.');
      return data;
    },
    [token],
  );
  const load = useCallback(async () => setLessons((await call('', 'GET')).lessons), [call]);
  useEffect(() => {
    load().catch((e) => {
      setError(e.message);
      setLessons([]);
    });
  }, [load]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setError(null);
    setMsg(null);
    try {
      const m = await fn();
      await load();
      if (m) setMsg(m);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };
  const decide = (id: string, status: 'approved' | 'rejected') => run(id, async () => void (await call(`/${id}`, 'PATCH', { status })));

  const proposed = (lessons || []).filter((l) => l.status === 'proposed');
  const approved = (lessons || []).filter((l) => l.status === 'approved');
  const iconBtn = 'shrink-0 w-9 h-9 grid place-items-center rounded-full border border-white/15 hover:border-white/40 disabled:opacity-40 cursor-pointer';

  return (
    <>
      <p className="text-sm text-white/60">Cada semana repasa sus conversaciones y propone qué mejorar. Solo aplica lo que apruebes aquí.</p>
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        {msg && <p className="mt-3 text-sm text-white/75">{msg}</p>}
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Por revisar</h3>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run('analyse', async () => {
                const r = await call('', 'POST', { analyse: true });
                return r.proposed ? `Ha repasado ${r.reviewed} conversaciones y propone ${r.proposed}.` : `Ha repasado ${r.reviewed} conversaciones y no ve nada nuevo que se repita.`;
              })
            }
            className="inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            {busy === 'analyse' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
            {busy === 'analyse' ? 'Repasando…' : 'Repasar ahora'}
          </button>
        </div>
        {lessons === null ? (
          <p className="mt-3 text-sm text-white/50">Cargando…</p>
        ) : proposed.length === 0 ? (
          <p className="mt-3 text-sm text-white/50">Nada pendiente.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/10">
            {proposed.map((l) => (
              <li key={l.id} className="flex items-start gap-3 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px]">{l.body}</p>
                  {l.why && <p className="mt-1 text-xs text-white/50">{l.why}</p>}
                </div>
                <button type="button" disabled={!!busy} onClick={() => decide(l.id, 'approved')} aria-label={`Aprobar: ${l.body}`} title="Aprobar" className={iconBtn}>
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>
                <button type="button" disabled={!!busy} onClick={() => decide(l.id, 'rejected')} aria-label={`Descartar: ${l.body}`} title="Descartar" className={iconBtn}>
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h3 className="text-sm font-semibold">Ya lo aplica</h3>
        {approved.length === 0 ? (
          <p className="mt-3 text-sm text-white/50">Todavía nada.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/10">
            {approved.map((l) => (
              <li key={l.id} className="flex items-start gap-3 py-3">
                <p className="flex-1 min-w-0 text-[15px]">{l.body}</p>
                <button type="button" disabled={!!busy} onClick={() => decide(l.id, 'rejected')} aria-label={`Quitar: ${l.body}`} title="Quitar" className={iconBtn}>
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          void run('add', async () => {
            await call('', 'POST', { body: text });
            setText('');
            return 'Guardado. Lo aplica desde su próximo mensaje.';
          });
        }}
      >
        <label htmlFor="tomas-lesson" className="text-sm font-semibold">Enséñale algo tú</label>
        <textarea
          id="tomas-lesson"
          rows={2}
          maxLength={260}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Si alguien dice que tiene miedo a no encajar por no saber Revit, tranquilízale: se empieza desde la base."
          className="mt-2 w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2.5 text-[15px] placeholder:text-white/35 focus:outline-none focus:border-[var(--signal)]"
        />
        <button type="submit" disabled={!!busy || text.trim().length < 12} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--signal)] text-black px-4 py-2 text-sm font-semibold disabled:opacity-40 cursor-pointer">
          {busy === 'add' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />} Añadir
        </button>
      </form>
    </>
  );
}
