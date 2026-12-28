'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ExternalLink, FileText, GraduationCap, ListChecks, Plus, Search } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import { EmptyState, MoreMenu, Page, Skeleton } from '@/components/portal/ui';
import AdmissionDetail from '@/components/portal/admissions/AdmissionDetail';
import AdmissionSettings from '@/components/portal/admissions/AdmissionSettings';
import InviteStudent from '@/components/portal/admissions/InviteStudent';
import { STATUS_TEAM_LABEL, formatEurCents, type ApplicationStatus } from '@/lib/students';
import { cn } from '@/lib/utils';

type AdmissionRow = {
  id: string;
  status: ApplicationStatus;
  source: 'web' | 'invite';
  modality: 'presencial' | 'online';
  cohortId: string | null;
  leadId: string | null;
  country: string;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  name: string;
  email: string;
  phone: string;
  docs: { required: number; uploaded: number; approved: number; toReview: number };
  pay: { total: number; paid: number; overdue: number; toConfirm: number };
};
type CohortLite = { id: string; name: string; starts_at: string };

type Tab = 'todo' | 'progress' | 'accepted' | 'closed' | 'all';

/** Pide algo al equipo: documentos por revisar, justificantes por confirmar o solicitud enviada sin decidir. */
const needsTeam = (a: AdmissionRow) => a.status === 'submitted' || a.docs.toReview > 0 || a.pay.toConfirm > 0;

function bucket(a: AdmissionRow): Exclude<Tab, 'all' | 'todo'> {
  if (a.status === 'accepted') return 'accepted';
  if (a.status === 'rejected' || a.status === 'withdrawn') return 'closed';
  return 'progress';
}

const STATUS_TONE: Record<ApplicationStatus, string> = {
  draft: 'pn-state',
  submitted: 'pn-state pn-state-needs',
  needs_changes: 'pn-state pn-state-awaiting',
  accepted: 'pn-state pn-state-tomas',
  rejected: 'pn-state',
  withdrawn: 'pn-state',
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

export default function SolicitudesPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const router = useRouter();
  const params = useSearchParams();
  const [rows, setRows] = useState<AdmissionRow[] | null>(null);
  const [cohorts, setCohorts] = useState<CohortLite[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('todo');
  const [query, setQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const openId = params?.get('open') || null;
  const setOpen = (id: string | null) => router.replace(id ? `/portal/solicitudes?open=${id}` : '/portal/solicitudes', { scroll: false });

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const data = await crm<{ applications: AdmissionRow[]; cohorts: CohortLite[] }>(token, '/api/admissions');
      setRows(data.applications);
      setCohorts(data.cohorts);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes');
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const r = rows || [];
    return { todo: r.filter(needsTeam).length, progress: r.filter((a) => bucket(a) === 'progress').length, accepted: r.filter((a) => bucket(a) === 'accepted').length, closed: r.filter((a) => bucket(a) === 'closed').length, all: r.length };
  }, [rows]);

  // Si no hay nada que revisar, se abre en «En curso»
  useEffect(() => {
    if (rows && counts.todo === 0 && tab === 'todo') setTab('progress');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows || [])
      .filter((a) => (tab === 'all' ? true : tab === 'todo' ? needsTeam(a) : bucket(a) === tab))
      .filter((a) => !q || `${a.name} ${a.email} ${a.phone}`.toLowerCase().includes(q));
  }, [rows, tab, query]);

  const cohortName = (id: string | null) => cohorts.find((c) => c.id === id)?.name || '—';
  const tabs: { id: Tab; label: string; hot?: boolean }[] = [
    { id: 'todo', label: 'Por revisar', hot: true },
    { id: 'progress', label: 'En curso' },
    { id: 'accepted', label: 'Admitidos' },
    { id: 'closed', label: 'Cerradas' },
    { id: 'all', label: 'Todas' },
  ];

  return (
    <Page
      title="Solicitudes"
      subtitle="Admisión al Máster BIM: documentación y pagos"
      actions={
        <>
          <button type="button" onClick={() => setInviteOpen(true)} className="inline-flex bg-[var(--signal)] text-[var(--signal-ink)] hover:brightness-110 transition cursor-pointer items-center gap-2 h-9 px-4 rounded-full text-sm font-semibold">
            <Plus className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Invitar alumno</span>
          </button>
          <MoreMenu
            items={[
              { label: 'Documentos que se piden y transferencia', icon: <ListChecks className="w-4 h-4" />, onSelect: () => setSettingsOpen(true) },
              { label: 'Ver el espacio de alumnos', icon: <ExternalLink className="w-4 h-4" />, onSelect: () => window.open('/alumnos', '_blank', 'noopener') },
            ]}
          />
        </>
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--portal-line)]">
        <div className="pn-tabs !border-b-0 overflow-x-auto" role="tablist" aria-label="Qué solicitudes ver">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="pn-tab whitespace-nowrap">
              {t.label} <span className={cn('pn-tab-count', t.hot && counts[t.id] > 0 && 'pn-tab-count-hot')}>{counts[t.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative pb-2">
          <Search className="w-4 h-4 text-white/35 absolute left-3.5 top-[calc(50%-4px)] -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar nombre o email…"
            aria-label="Buscar solicitudes"
            className="w-full sm:w-60 h-9 pl-10 pr-3 border border-[var(--portal-line-strong)] rounded-full text-sm outline-none placeholder:text-white/35"
          />
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-[#dc4b34]">{error}</p>}

      {!rows ? (
        <div className="grid gap-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
        </div>
      ) : shown.length === 0 ? (
        <div className="card-liquid rounded-3xl">
          <EmptyState
            icon={tab === 'todo' ? <FileText className="w-6 h-6" /> : <GraduationCap className="w-6 h-6" />}
            title={rows.length === 0 ? 'Aún no hay solicitudes' : tab === 'todo' ? 'Nada por revisar' : 'Ninguna solicitud aquí'}
            text={
              rows.length === 0
                ? 'Invita a un lead después de la llamada o comparte idesie.com/alumnos para que pidan plaza. Antes, define qué documentos se piden.'
                : tab === 'todo'
                  ? 'Cuando un alumno envíe su solicitud o suba un justificante, aparecerá aquí.'
                  : undefined
            }
            action={
              rows.length === 0 ? (
                <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex bg-[var(--signal)] text-[var(--signal-ink)] hover:brightness-110 transition cursor-pointer items-center gap-2 h-9 px-4 rounded-full text-sm font-semibold">
                  <ListChecks className="w-4 h-4" aria-hidden="true" /> Definir documentos
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="card-liquid rounded-3xl overflow-x-auto">
          <table className="pn-table w-full min-w-[760px]">
            <thead>
              <tr>
                <th>Persona</th>
                <th>Estado</th>
                <th>Documentos</th>
                <th>Pagos</th>
                <th className="hidden lg:table-cell">Convocatoria</th>
                <th>Actualizada</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} onClick={() => setOpen(a.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(a.id)}>
                  <td>
                    <p className="font-medium">{a.name || a.email}</p>
                    <p className="text-xs text-white/50">{a.email}</p>
                  </td>
                  <td>
                    <span className={STATUS_TONE[a.status]}>{STATUS_TEAM_LABEL[a.status]}</span>
                  </td>
                  <td className="text-sm tabular-nums">
                    {a.docs.required ? `${a.docs.uploaded}/${a.docs.required}` : '—'}
                    {a.docs.toReview > 0 && <span className="ml-2 pn-chip">{a.docs.toReview} por revisar</span>}
                  </td>
                  <td className="text-sm tabular-nums">
                    {a.pay.total ? `${formatEurCents(a.pay.paid)} / ${formatEurCents(a.pay.total)}` : '—'}
                    {a.pay.toConfirm > 0 && <span className="ml-2 pn-chip">justificante</span>}
                    {a.pay.overdue > 0 && <span className="ml-2 text-xs text-[#dc4b34]">vencido</span>}
                  </td>
                  <td className="hidden lg:table-cell text-sm text-white/60">{a.modality === 'online' ? 'Online' : cohortName(a.cohortId)}</td>
                  <td className="text-sm text-white/50">{shortDate(a.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openId && <AdmissionDetail id={openId} token={token} cohorts={cohorts} onClose={() => setOpen(null)} onChanged={load} />}
      {settingsOpen && <AdmissionSettings token={token} onClose={() => setSettingsOpen(false)} />}
      {inviteOpen && (
        <InviteStudent
          token={token}
          cohorts={cohorts}
          onClose={() => setInviteOpen(false)}
          onDone={(id) => {
            load();
            setInviteOpen(false);
            setOpen(id);
          }}
        />
      )}
    </Page>
  );
}
