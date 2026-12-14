'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, ExternalLink, Loader2, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import Modal from '@/components/portal/Modal';
import { EmptyState, Page, Panel, Skeleton } from '@/components/portal/ui';
import {
  JOB_BOARD_PATH,
  MODALITY_LABEL,
  STATUS_LABEL,
  isOfferVisible,
  type JobMember,
  type JobOffer,
  type OfferModality,
  type OfferStatus,
} from '@/lib/jobBoard';
import { cn } from '@/lib/utils';

type Application = { id: string; message: string; createdAt: string; name: string; email: string; kind: string; program: string };
type Offer = JobOffer & { applications: Application[] };

const inputCls = 'w-full min-h-11 rounded-xl bg-white/[0.05] border border-[var(--portal-line-strong)] px-3.5 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--signal)]';
const areaCls = 'w-full rounded-xl bg-white/[0.05] border border-[var(--portal-line-strong)] px-3.5 py-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[var(--signal)]';
const lblCls = 'block text-xs font-medium text-white/60 mb-1.5';
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

function OfferForm({ initial, token, onDone, onClose }: { initial: Offer | null; token?: string; onDone: () => void; onClose: () => void }) {
  const [f, setF] = useState({
    title: initial?.title ?? '',
    company: initial?.company ?? '',
    location: initial?.location ?? '',
    modality: (initial?.modality ?? 'presencial') as OfferModality,
    contract: initial?.contract ?? '',
    salary: initial?.salary ?? '',
    description: initial?.description ?? '',
    requirements: initial?.requirements ?? '',
    applyUrl: initial?.applyUrl ?? '',
    expiresAt: toDateInput(initial?.expiresAt ?? null),
    status: (initial?.status ?? 'draft') as OfferStatus,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const save = async (status: OfferStatus) => {
    setSaving(true);
    setError(null);
    try {
      // La fecha de cierre cuenta hasta el final de ese día (hora de Madrid aproximada)
      const body = { ...f, status, expiresAt: f.expiresAt ? `${f.expiresAt}T23:59:00+01:00` : null };
      if (initial) await crm(token, `/api/jobs/offers/${initial.id}`, { method: 'PATCH', body });
      else await crm(token, '/api/jobs/offers', { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setSaving(false);
    }
  };

  return (
    <Modal title={initial ? 'Editar oferta' : 'Nueva oferta'} onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save('published');
        }}
        className="grid gap-4"
      >
        {initial?.source === 'empresa' && (
          <div className="rounded-xl border border-[var(--portal-line-strong)] bg-white/[0.03] p-4 text-sm grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
            <p className="sm:col-span-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--signal)] mb-1">Enviada por la empresa desde la web</p>
            <p><span className="text-white/50">CIF:</span> {initial.companyInfo.cif || '—'}</p>
            <p><span className="text-white/50">Sector:</span> {initial.companyInfo.sector || '—'}</p>
            <p><span className="text-white/50">Contacto:</span> {initial.companyInfo.contactName}</p>
            <p><span className="text-white/50">Email:</span> <a className="text-[var(--signal)] hover:underline" href={`mailto:${initial.companyInfo.contactEmail}`}>{initial.companyInfo.contactEmail}</a></p>
            <p><span className="text-white/50">Teléfono:</span> {initial.companyInfo.contactPhone || '—'}</p>
            <p><span className="text-white/50">Web:</span> {initial.companyInfo.web ? <a className="text-[var(--signal)] hover:underline" href={initial.companyInfo.web} target="_blank" rel="noopener noreferrer">{initial.companyInfo.web}</a> : '—'}</p>
            <p><span className="text-white/50">Vacantes:</span> {initial.vacancies}</p>
            <p><span className="text-white/50">Anónima:</span> {initial.anonymous ? 'Sí, los alumnos ven «Empresa confidencial»' : 'No'}</p>
            {initial.profiles.length > 0 && <p className="sm:col-span-2"><span className="text-white/50">Perfiles:</span> {initial.profiles.join(', ')}</p>}
            <p className="sm:col-span-2 text-xs text-white/45 mt-1">Al publicarla se avisa a la empresa por email, y cada candidatura le llega directamente.</p>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={lblCls} htmlFor="jo-title">Puesto</label>
            <input id="jo-title" className={inputCls} value={f.title} onChange={set('title')} placeholder="BIM Coordinator" required minLength={3} maxLength={160} />
          </div>
          <div>
            <label className={lblCls} htmlFor="jo-company">Empresa</label>
            <input id="jo-company" className={inputCls} value={f.company} onChange={set('company')} placeholder="Ferrovial" required minLength={2} maxLength={120} />
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className={lblCls} htmlFor="jo-loc">Ubicación</label>
            <input id="jo-loc" className={inputCls} value={f.location} onChange={set('location')} placeholder="Madrid" maxLength={120} />
          </div>
          <div>
            <label className={lblCls} htmlFor="jo-mod">Modalidad</label>
            <select id="jo-mod" className={inputCls} value={f.modality} onChange={set('modality')}>
              {(Object.keys(MODALITY_LABEL) as OfferModality[]).map((m) => <option key={m} value={m}>{MODALITY_LABEL[m]}</option>)}
            </select>
          </div>
          <div>
            <label className={lblCls} htmlFor="jo-exp">Cierre (opcional)</label>
            <input id="jo-exp" type="date" className={inputCls} value={f.expiresAt} onChange={set('expiresAt')} />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={lblCls} htmlFor="jo-contract">Contrato (opcional)</label>
            <input id="jo-contract" className={inputCls} value={f.contract} onChange={set('contract')} placeholder="Indefinido · jornada completa" maxLength={120} />
          </div>
          <div>
            <label className={lblCls} htmlFor="jo-salary">Salario (opcional)</label>
            <input id="jo-salary" className={inputCls} value={f.salary} onChange={set('salary')} placeholder="30.000 – 36.000 € brutos/año" maxLength={120} />
          </div>
        </div>
        <div>
          <label className={lblCls} htmlFor="jo-desc">Descripción del puesto <span className="text-white/40">(una línea en blanco separa párrafos; empieza con «-» para hacer una lista)</span></label>
          <textarea id="jo-desc" rows={6} className={areaCls} value={f.description} onChange={set('description')} maxLength={8000} />
        </div>
        <div>
          <label className={lblCls} htmlFor="jo-req">Qué buscan (opcional)</label>
          <textarea id="jo-req" rows={4} className={areaCls} value={f.requirements} onChange={set('requirements')} maxLength={4000} placeholder={'- 2 años de experiencia con Revit\n- Inglés B2'} />
        </div>
        <div>
          <label className={lblCls} htmlFor="jo-url">Enlace para inscribirse en la web de la empresa (opcional)</label>
          <input id="jo-url" type="url" className={inputCls} value={f.applyUrl} onChange={set('applyUrl')} placeholder="https://…" maxLength={500} />
          <p className="text-xs text-white/40 mt-1.5">Sin enlace, los alumnos pulsan «Me interesa» y te llega aquí su candidatura.</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-xl text-sm text-white/70 hover:text-white cursor-pointer">Cancelar</button>
          <button type="button" disabled={saving} onClick={(e) => (e.currentTarget.form?.reportValidity() ? save('draft') : null)} className="min-h-11 px-5 rounded-xl border border-[var(--portal-line-strong)] text-sm text-white/80 hover:text-white cursor-pointer disabled:opacity-60">
            Guardar borrador
          </button>
          <button type="submit" disabled={saving} className="portal-cta min-h-11 px-6 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} {initial?.status === 'published' ? 'Guardar' : 'Publicar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MembersForm({ token, onDone, onClose }: { token?: string; onDone: (msg: string) => void; onClose: () => void }) {
  const [list, setList] = useState('');
  const [kind, setKind] = useState<'alumni' | 'alumno'>('alumni');
  const [program, setProgram] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Dar acceso a la bolsa" onClose={onClose} wide>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          try {
            const r = await crm<{ added: number; invalid: string[] }>(token, '/api/jobs/members', { method: 'POST', body: { list, kind, program } });
            onDone(`${r.added} ${r.added === 1 ? 'persona con acceso' : 'personas con acceso'}${r.invalid.length ? ` · ${r.invalid.length} líneas sin email válido: ${r.invalid.slice(0, 3).join(', ')}${r.invalid.length > 3 ? '…' : ''}` : ''}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo guardar');
            setSaving(false);
          }
        }}
      >
        <div>
          <label className={lblCls} htmlFor="jm-list">Emails, uno por línea <span className="text-white/40">(vale «email», «email; nombre» o «Nombre &lt;email&gt;», copiado de Excel)</span></label>
          <textarea id="jm-list" rows={8} className={cn(areaCls, 'font-mono')} value={list} onChange={(e) => setList(e.target.value)} placeholder={'ana@empresa.com; Ana López\nLuis Pérez <luis@gmail.com>'} required />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={lblCls} htmlFor="jm-kind">Son…</label>
            <select id="jm-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as 'alumni' | 'alumno')}>
              <option value="alumni">Alumni (ya terminaron)</option>
              <option value="alumno">Alumnos en curso</option>
            </select>
          </div>
          <div>
            <label className={lblCls} htmlFor="jm-prog">Programa / promoción (opcional)</label>
            <input id="jm-prog" className={inputCls} value={program} onChange={(e) => setProgram(e.target.value)} placeholder="MBIM 2025–2026" maxLength={120} />
          </div>
        </div>
        <p className="text-xs text-white/45">Entran con un enlace que les llega a ese email: no hace falta mandarles contraseña. Si alguien ya estaba, se le reactiva el acceso.</p>
        {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-xl text-sm text-white/70 hover:text-white cursor-pointer">Cancelar</button>
          <button type="submit" disabled={saving} className="portal-cta min-h-11 px-6 rounded-xl text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Dar acceso
          </button>
        </div>
      </form>
    </Modal>
  );
}

function offerState(o: Offer) {
  if (o.status === 'published' && !isOfferVisible(o)) return { label: 'Caducada', cls: 'text-amber-300 bg-amber-400/10' };
  if (o.status === 'published') return { label: STATUS_LABEL.published, cls: 'text-emerald-300 bg-emerald-400/10' };
  if (o.status === 'closed') return { label: STATUS_LABEL.closed, cls: 'text-white/45 bg-white/[0.06]' };
  if (o.status === 'pending') return { label: STATUS_LABEL.pending, cls: 'text-amber-300 bg-amber-400/15' };
  if (o.status === 'rejected') return { label: STATUS_LABEL.rejected, cls: 'text-red-300 bg-red-400/10' };
  return { label: STATUS_LABEL.draft, cls: 'text-sky-300 bg-sky-400/10' };
}

export default function JobsPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [tab, setTab] = useState<'offers' | 'members'>('offers');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [members, setMembers] = useState<JobMember[] | null>(null);
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, m] = await Promise.all([crm<{ offers: Offer[] }>(token, '/api/jobs/offers'), crm<{ members: JobMember[] }>(token, '/api/jobs/members')]);
      setOffers(o.offers);
      setMembers(m.members);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar');
    }
  }, [token]);
  useEffect(() => {
    if (token) load();
  }, [token, load]);

  // Desde el email «Oferta nueva para revisar»: /portal/jobs?open=ID abre esa oferta
  useEffect(() => {
    if (!offers) return;
    const id = new URLSearchParams(window.location.search).get('open');
    if (!id) return;
    const found = offers.find((o) => o.id === id);
    if (found) setEditing(found);
    window.history.replaceState(null, '', window.location.pathname);
  }, [offers]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar');
    }
  };
  const setStatus = (o: Offer, status: OfferStatus) => act(() => crm(token, `/api/jobs/offers/${o.id}`, { method: 'PATCH', body: { ...o, status } }));
  const removeOffer = (o: Offer) => window.confirm(`¿Borrar la oferta «${o.title}» y sus candidaturas?`) && act(() => crm(token, `/api/jobs/offers/${o.id}`, { method: 'DELETE' }));
  const toggleMember = (m: JobMember) => act(() => crm(token, `/api/jobs/members/${m.id}`, { method: 'PATCH', body: { active: !m.active } }));
  const removeMember = (m: JobMember) => window.confirm(`¿Quitar del todo a ${m.email}? Se borran también sus candidaturas.`) && act(() => crm(token, `/api/jobs/members/${m.id}`, { method: 'DELETE' }));

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (members || []).filter((m) => !q || m.email.includes(q) || m.name.toLowerCase().includes(q) || m.program.toLowerCase().includes(q));
  }, [members, query]);
  const totalApps = (offers || []).reduce((n, o) => n + o.applications.length, 0);

  return (
    <Page
      title="Bolsa de empleo"
      subtitle="Ofertas para alumnos y alumni, quién tiene acceso y quién se interesa"
      actions={
        <div className="flex flex-wrap gap-2">
          <a href={JOB_BOARD_PATH} target="_blank" rel="noopener" className="min-h-10 px-4 rounded-xl border border-[var(--portal-line-strong)] text-sm text-white/75 hover:text-white inline-flex items-center gap-2">
            <ExternalLink className="w-4 h-4" aria-hidden="true" /> Ver la bolsa
          </a>
          {tab === 'offers' ? (
            <button onClick={() => setEditing('new')} className="portal-cta min-h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Plus className="w-4 h-4" aria-hidden="true" /> Nueva oferta
            </button>
          ) : (
            <button onClick={() => setAdding(true)} className="portal-cta min-h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
              <UserPlus className="w-4 h-4" aria-hidden="true" /> Dar acceso
            </button>
          )}
        </div>
      }
    >
      <div role="tablist" aria-label="Bolsa de empleo" className="inline-flex rounded-xl border border-[var(--portal-line)] p-1 gap-1">
        {([
          ['offers', `Ofertas${offers ? ` · ${offers.length}` : ''}${offers?.some((o) => o.status === 'pending') ? ` (${offers.filter((o) => o.status === 'pending').length} en revisión)` : ''}`],
          ['members', `Personas con acceso${members ? ` · ${members.filter((m) => m.active).length}` : ''}`],
        ] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-9 px-4 rounded-lg text-sm cursor-pointer', tab === k ? 'bg-white/[0.1] text-white font-semibold' : 'text-white/60 hover:text-white')}>
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-500/15 text-red-300 px-4 py-3 text-sm">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-500/10 text-emerald-300 px-4 py-3 text-sm">{notice}</p>}

      {tab === 'offers' ? (
        <Panel title={totalApps ? `${totalApps} ${totalApps === 1 ? 'candidatura' : 'candidaturas'} en total` : undefined}>
          {!offers ? (
            <div className="grid gap-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
          ) : offers.length === 0 ? (
            <EmptyState icon={<Briefcase className="w-6 h-6" />} title="Aún no hay ofertas" text="Crea la primera: solo la ven las personas con acceso a la bolsa." action={<button onClick={() => setEditing('new')} className="portal-cta min-h-10 px-5 rounded-xl text-sm font-semibold cursor-pointer">Crear oferta</button>} />
          ) : (
            <ul className="divide-y divide-[var(--portal-line)]">
              {offers.map((o) => {
                const s = offerState(o);
                return (
                  <li key={o.id} className="py-3.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button onClick={() => setEditing(o)} className="text-left min-w-0 flex-1 basis-64 cursor-pointer">
                        <span className="font-semibold">{o.title}</span>
                        {o.source === 'empresa' && <span className="ml-2 align-middle text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.08] text-white/60">Empresa</span>}
                        <span className="block text-xs text-white/50 mt-0.5 truncate">
                          {o.company}{o.location ? ` · ${o.location}` : ''} · {MODALITY_LABEL[o.modality]} · {o.publishedAt ? `publicada ${fmt(o.publishedAt)}` : `creada ${fmt(o.createdAt)}`}{o.expiresAt ? ` · cierra ${fmt(o.expiresAt)}` : ''}
                        </span>
                      </button>
                      <button onClick={() => setOpen(open === o.id ? null : o.id)} disabled={!o.applications.length} className="min-h-9 px-3 rounded-lg text-xs text-white/75 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default disabled:opacity-50">
                        <Users className="w-3.5 h-3.5" aria-hidden="true" /> {o.applications.length} {o.applications.length === 1 ? 'interesado' : 'interesados'}
                      </button>
                      <span className={cn('text-xs font-medium px-2.5 py-1 rounded-full', s.cls)}>{s.label}</span>
                      <div className="flex items-center gap-1">
                        {o.status === 'pending' && (
                          <button onClick={() => window.confirm(`¿Rechazar «${o.title}»? No se publicará (la empresa lo verá en su seguimiento).`) && setStatus(o, 'rejected')} className="min-h-9 px-3 rounded-lg text-xs text-white/70 hover:text-red-300 hover:bg-white/[0.06] cursor-pointer">Rechazar</button>
                        )}
                        {o.status === 'published' ? (
                          <button onClick={() => setStatus(o, 'closed')} className="min-h-9 px-3 rounded-lg text-xs text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer">Cerrar</button>
                        ) : (
                          <button onClick={() => setStatus(o, 'published')} className="min-h-9 px-3 rounded-lg text-xs text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer">Publicar</button>
                        )}
                        <button onClick={() => removeOffer(o)} aria-label={`Borrar ${o.title}`} className="w-9 h-9 rounded-lg flex items-center justify-center text-white/45 hover:text-red-300 hover:bg-white/[0.06] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                    {open === o.id && (
                      <ul className="mt-3 grid gap-2">
                        {o.applications.map((a) => (
                          <li key={a.id} className="rounded-xl bg-white/[0.04] border border-[var(--portal-line)] px-4 py-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                <span className="font-semibold">{a.name || a.email}</span>{' '}
                                <a href={`mailto:${a.email}?subject=${encodeURIComponent(`Oferta: ${o.title} · ${o.company}`)}`} className="text-[var(--signal)] hover:underline">{a.email}</a>
                              </span>
                              <span className="text-xs text-white/45">{a.kind === 'alumno' ? 'Alumno' : 'Alumni'}{a.program ? ` · ${a.program}` : ''} · {fmt(a.createdAt)}</span>
                            </div>
                            {a.message && <p className="text-white/70 mt-2 whitespace-pre-line">{a.message}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      ) : (
        <Panel>
          {!members ? (
            <div className="grid gap-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          ) : members.length === 0 ? (
            <EmptyState icon={<Users className="w-6 h-6" />} title="Nadie tiene acceso todavía" text="Pega los emails de tus alumnos y alumni: entrarán con un enlace que les llega al correo." action={<button onClick={() => setAdding(true)} className="portal-cta min-h-10 px-5 rounded-xl text-sm font-semibold cursor-pointer">Dar acceso</button>} />
          ) : (
            <>
              <input aria-label="Buscar" className={cn(inputCls, 'mb-3')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por email, nombre o programa" />
              <ul className="divide-y divide-[var(--portal-line)]">
                {filteredMembers.map((m) => (
                  <li key={m.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-56">
                      <span className="font-medium">{m.name || m.email}</span>
                      <span className="block text-xs text-white/50 mt-0.5 truncate">
                        {m.name ? `${m.email} · ` : ''}{m.kind === 'alumno' ? 'Alumno' : 'Alumni'}{m.program ? ` · ${m.program}` : ''} · {m.lastLoginAt ? `último acceso ${fmt(m.lastLoginAt)}` : 'aún no ha entrado'}
                      </span>
                    </div>
                    <span className={cn('text-xs font-medium px-2.5 py-1 rounded-full', m.active ? 'text-emerald-300 bg-emerald-400/10' : 'text-white/45 bg-white/[0.06]')}>{m.active ? 'Con acceso' : 'Sin acceso'}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => toggleMember(m)} className="min-h-9 px-3 rounded-lg text-xs text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer">{m.active ? 'Quitar acceso' : 'Devolver acceso'}</button>
                      <button onClick={() => removeMember(m)} aria-label={`Borrar ${m.email}`} className="w-9 h-9 rounded-lg flex items-center justify-center text-white/45 hover:text-red-300 hover:bg-white/[0.06] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      )}

      {editing && <OfferForm initial={editing === 'new' ? null : editing} token={token} onClose={() => setEditing(null)} onDone={() => { setEditing(null); load(); }} />}
      {adding && <MembersForm token={token} onClose={() => setAdding(false)} onDone={(msg) => { setAdding(false); setNotice(msg); load(); }} />}
    </Page>
  );
}
