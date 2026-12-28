'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ExternalLink, GraduationCap, ListChecks, Plus, Search } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import { EmptyState, MoreMenu, Page, Skeleton } from '@/components/portal/ui';
import AdmissionDetail from '@/components/portal/admissions/AdmissionDetail';
import AdmissionSettings from '@/components/portal/admissions/AdmissionSettings';
import InviteStudent from '@/components/portal/admissions/InviteStudent';
import StudentCardView from '@/components/portal/admissions/StudentCardView';
import { studentCards, type AdmissionRow, type PlanLite, type StudentCard } from '@/lib/studentCards';

type CohortLite = { id: string; name: string; starts_at: string };

type View = 'open' | 'online' | 'presencial' | 'closed';

/** Alumnos: una tarjeta por persona con su camino entero (documentos, admisión, pago y campus) y lo que toca ahora. */
export default function SolicitudesPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const router = useRouter();
  const params = useSearchParams();
  const [rows, setRows] = useState<AdmissionRow[] | null>(null);
  const [cohorts, setCohorts] = useState<CohortLite[]>([]);
  const [error, setError] = useState('');
  const [plans, setPlans] = useState<PlanLite[]>([]);
  const [view, setView] = useState<View>('open');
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
      // Las cuotas completan la tarjeta: si fallan, se avisa y se siguen viendo las solicitudes
      crm<{ plans: PlanLite[] }>(token, '/api/installments')
        .then((r) => setPlans(r.plans || []))
        .catch(() => setError('No se han podido cargar las cuotas: las tarjetas pueden estar incompletas.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes');
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);

  const cards = useMemo(() => studentCards(rows || [], plans), [rows, plans]);
  const inView = (c: StudentCard, v: View) => (v === 'closed' ? c.turn === 'closed' : c.turn !== 'closed' && (v === 'open' || c.modality === v));
  const q = query.trim().toLowerCase();
  const shown = cards.filter((c) => (q ? `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q) : inView(c, view)));
  const team = cards.filter((c) => c.turn === 'team').length;
  const cohortName = (id: string | null) => cohorts.find((c) => c.id === id)?.name;
  const views: { id: View; label: string }[] = [{ id: 'open', label: 'Todos' }, { id: 'online', label: 'Online' }, { id: 'presencial', label: 'Presencial' }, { id: 'closed', label: 'Cerrados' }];

  return (
    <Page
      title="Alumnos"
      subtitle={!rows ? undefined : team === 0 ? 'Nada pendiente por tu parte' : team === 1 ? '1 alumno te necesita' : `${team} alumnos te necesitan`}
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
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
          <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar alumno" aria-label="Buscar alumno" className="w-full h-10 pl-10 pr-3 border border-[var(--portal-line-strong)] rounded-full text-sm outline-none" />
        </div>
        <div className="flex gap-1 overflow-x-auto scrollbar-hide" role="group" aria-label="Qué alumnos ver">
          {views.map((v) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} className="pn-filter">
              {v.label} <span className="pn-filter-n">{cards.filter((c) => inView(c, v.id)).length}</span>
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}

      {!rows ? (
        !error && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60" />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-6 h-6" />}
          title={cards.length === 0 ? 'Aún no hay alumnos' : q ? 'Nadie con ese nombre' : 'Nadie aquí'}
          text={cards.length === 0 ? 'Después de la llamada, invita a la persona: recibe un email y sube sus documentos desde su espacio.' : undefined}
          action={cards.length === 0 ? <button type="button" onClick={() => setInviteOpen(true)} className="h-10 px-5 rounded-full portal-cta text-sm cursor-pointer">Invitar alumno</button> : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => <StudentCardView key={c.key} card={c} cohort={cohortName(c.cohortId)} />)}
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
