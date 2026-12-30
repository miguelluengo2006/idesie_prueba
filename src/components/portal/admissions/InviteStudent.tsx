'use client';

import { useEffect, useState } from 'react';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import { Loader2 } from 'lucide-react';
import Modal from '@/components/portal/Modal';
import { crm } from '@/components/portal/crmApi';
import { PROGRAMS, modalityOf, type ProgramId } from '@/lib/students';
import DocPicker, { type DocChoice } from './DocPicker';
import { inputCls, lblCls, primaryBtn } from './shared';

type Cohort = { id: string; name: string; starts_at: string };

/** Abre el espacio de alumno a alguien (desde un lead o a mano) y le manda el acceso por email. */
export default function InviteStudent({
  token,
  cohorts,
  lead,
  onClose,
  onDone,
}: {
  token?: string;
  cohorts: Cohort[];
  lead?: { id: string; name: string; email: string; phone: string; cohortId?: string | null; online?: boolean };
  onClose: () => void;
  onDone: (applicationId: string) => void;
}) {
  const [f, setF] = useState({ name: lead?.name || '', email: lead?.email || '', phone: lead?.phone || '', cohortId: lead?.cohortId || cohorts[0]?.id || '', program: (lead?.online ? 'mbim-online' : 'mbim') as ProgramId });
  const [catalog, setCatalog] = useState<DocChoice[] | null>(null);
  const [docs, setDocs] = useState<DocChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  useEffect(() => {
    crm<{ requirements: DocChoice[] }>(token, '/api/admissions/settings').then((r) => setCatalog(r.requirements)).catch(() => setError('No se ha podido cargar la lista de documentos. Cierra y vuelve a abrir.'));
  }, [token]);
  // Al cambiar de máster se marcan los suyos; lo escrito a mano se conserva
  useEffect(() => {
    if (catalog) setDocs((cur) => [...catalog.filter((d) => !d.modality || d.modality === 'all' || d.modality === modalityOf(PROGRAMS[f.program].program)), ...cur.filter((d) => !d.id)]);
  }, [catalog, f.program]);
  return (
    <Modal title="Invitar al espacio de alumno" onClose={onClose} wide>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            const r = await crm<{ applicationId: string; emailed: boolean }>(token, '/api/admissions/invite', { method: 'POST', body: { ...f, leadId: lead?.id, cohortId: f.cohortId || null, docs } });
            if (!r.emailed) window.alert('La solicitud está creada, pero el email no ha salido. Revisa la configuración del correo.');
            onDone(r.applicationId);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo invitar');
            setBusy(false);
          }
        }}
      >
        <p className="text-sm text-white/60">Le llega un email con su enlace de acceso para subir la documentación. Si ya tiene una solicitud abierta, se reutiliza.</p>
        <div>
          <label className={lblCls} htmlFor="inv-name">Nombre</label>
          <input id="inv-name" className={inputCls} value={f.name} onChange={set('name')} required minLength={3} maxLength={160} />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={lblCls} htmlFor="inv-email">Email</label>
            <input id="inv-email" type="email" className={inputCls} value={f.email} onChange={set('email')} required maxLength={254} />
          </div>
          <div>
            <label className={lblCls} htmlFor="inv-phone">Teléfono</label>
            <input id="inv-phone" type="tel" className={inputCls} value={f.phone} onChange={set('phone')} required maxLength={40} />
          </div>
        </div>
        <div>
          <label className={lblCls} htmlFor="inv-mod">Máster</label>
          <select id="inv-mod" className={inputCls} value={f.program} onChange={set('program')}>
            {Object.entries(PROGRAMS).map(([k, x]) => <option key={k} value={k}>{x.short}{k === 'mbim-online' && !ONLINE_OPEN ? ' (aún sin abrir)' : ''}</option>)}
          </select>
        </div>
        {f.program === 'mbim' && cohorts.length > 0 && (
          <div>
            <label className={lblCls} htmlFor="inv-cohort">Convocatoria</label>
            <select id="inv-cohort" className={inputCls} value={f.cohortId} onChange={set('cohortId')}>
              {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <fieldset>
          <legend className={lblCls}>Qué documentos le pides</legend>
          {catalog ? <DocPicker catalog={catalog} value={docs} onChange={setDocs} /> : <p className="text-sm text-white/50">Cargando…</p>}
        </fieldset>
        {error && <p role="alert" className="text-sm text-[#dc4b34]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="pn-btn-ghost">Cancelar</button>
          <button type="submit" disabled={busy || !catalog} className={primaryBtn}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Enviar invitación
          </button>
        </div>
      </form>
    </Modal>
  );
}
