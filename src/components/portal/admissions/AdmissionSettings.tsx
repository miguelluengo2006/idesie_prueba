'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import Modal from '@/components/portal/Modal';
import { crm } from '@/components/portal/crmApi';
import { Skeleton } from '@/components/portal/ui';
import { areaCls, inputCls, lblCls, primaryBtn } from './shared';

type Req = { id?: string; label: string; help: string; required: boolean; modality: 'all' | 'presencial' | 'online'; kind?: 'file' | 'form' };

/** Lista de documentos que se piden (en orden) y los datos para pagar por transferencia. */
export default function AdmissionSettings({ token, onClose }: { token?: string; onClose: () => void }) {
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [transfer, setTransfer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    crm<{ requirements: Req[]; transferDetails: string }>(token, '/api/admissions/settings')
      .then((d) => {
        setReqs(d.requirements.map((r) => ({ id: r.id, label: r.label, help: r.help || '', required: r.required, modality: r.modality || 'all', kind: r.kind })));
        setTransfer(d.transferDetails || '');
      })
      .catch((e) => setError(e.message));
  }, [token]);

  const update = (i: number, patch: Partial<Req>) => setReqs((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setReqs((rs) => {
      const a = [...rs!];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });

  return (
    <Modal title="Documentos y transferencia" onClose={onClose} wide>
      {!reqs ? (
        <div className="grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : (
        <form
          className="grid gap-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            setSaved(false);
            try {
              const r = await crm<{ requirements: Req[] }>(token, '/api/admissions/settings', { method: 'POST', body: { requirements: reqs, transferDetails: transfer } });
              setReqs(r.requirements.map((x) => ({ id: x.id, label: x.label, help: x.help || '', required: x.required, modality: x.modality || 'all', kind: x.kind })));
              setSaved(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo guardar');
            } finally {
              setBusy(false);
            }
          }}
        >
          <section className="grid gap-3">
            <div>
              <h3 className="text-sm font-semibold">Documentos que se piden</h3>
              <p className="text-xs text-white/50 mt-1">El alumno los ve en este orden. Si quitas uno, los archivos ya subidos se conservan. Lo obligatorio de aquí se puede cambiar para cada persona en su ficha.</p>
            </div>
            {reqs.length === 0 && <p className="text-sm text-white/50">Aún no hay ninguno. Añade el primero, por ejemplo «DNI o pasaporte».</p>}
            <ol className="grid gap-2">
              {reqs.map((r, i) => (
                <li key={r.id || `new-${i}`} className="rounded-2xl border border-[var(--portal-line)] p-3 grid gap-2">
                  <div className="flex gap-2 items-start">
                    <span className="text-xs text-white/40 tabular-nums w-5 pt-3.5 text-right">{i + 1}</span>
                    <div className="flex-1 grid gap-2">
                      <input aria-label={`Nombre del documento ${i + 1}`} className={inputCls} value={r.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="DNI o pasaporte" required minLength={2} maxLength={120} />
                      <input aria-label={`Ayuda del documento ${i + 1}`} className={inputCls} value={r.help} onChange={(e) => update(i, { help: e.target.value })} placeholder="Ayuda para el alumno (opcional): por las dos caras, en vigor…" maxLength={600} />
                      {r.kind === 'form' && <p className="text-xs text-white/65">No se sube: el alumno la rellena y la firma en su espacio, y se guarda en PDF.</p>}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <select aria-label={`A quién se pide el documento ${i + 1}`} className={`${inputCls} !w-auto`} value={r.modality} onChange={(e) => update(i, { modality: e.target.value as Req['modality'] })}>
                        <option value="all">A todos</option>
                        <option value="presencial">Solo presencial</option>
                        <option value="online">Solo online</option>
                      </select>
                      <label className="inline-flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                        <input type="checkbox" checked={r.required} onChange={(e) => update(i, { required: e.target.checked })} className="accent-[var(--signal)] w-4 h-4" /> Obligatorio
                      </label>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)} className="w-9 h-9 rounded-lg grid place-items-center text-white/50 hover:text-white hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"><ArrowUp className="w-4 h-4" /></button>
                      <button type="button" aria-label="Bajar" disabled={i === reqs.length - 1} onClick={() => move(i, 1)} className="w-9 h-9 rounded-lg grid place-items-center text-white/50 hover:text-white hover:bg-white/[0.06] disabled:opacity-25 cursor-pointer"><ArrowDown className="w-4 h-4" /></button>
                      <button type="button" aria-label="Quitar" onClick={() => setReqs((rs) => rs!.filter((_, j) => j !== i))} className="w-9 h-9 rounded-lg grid place-items-center text-white/50 hover:text-[#dc4b34] hover:bg-white/[0.06] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => setReqs((rs) => [...rs!, { label: '', help: '', required: false, modality: 'all' }])} className="pn-btn-ghost justify-self-start">
              <Plus className="w-4 h-4" aria-hidden="true" /> Añadir documento
            </button>
          </section>
          <section>
            <label className={lblCls} htmlFor="adm-transfer">Datos para pagar por transferencia</label>
            <textarea id="adm-transfer" rows={4} className={areaCls} value={transfer} onChange={(e) => setTransfer(e.target.value)} maxLength={1500} placeholder={'Titular: …\nIBAN: …\nBIC/SWIFT: …'} />
            <p className="text-xs text-white/45 mt-1.5">El alumno los ve junto a sus pagos. Si lo dejas vacío, le decimos que los pida a admisiones.</p>
          </section>
          {error && <p role="alert" className="text-sm text-[#dc4b34]">{error}</p>}
          <div className="flex items-center justify-end gap-3">
            {saved && <span role="status" className="text-sm text-[var(--signal)]">Guardado</span>}
            <button type="button" onClick={onClose} className="pn-btn-ghost">Cerrar</button>
            <button type="submit" disabled={busy} className={primaryBtn}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Guardar
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
