'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowUp, TriangleAlert } from 'lucide-react';
import { useAuth } from '@/components/AuthContext';
import { crm } from '@/components/portal/crmApi';
import TemplateLibrary from '@/components/portal/TemplateLibrary';
import { LessonsPanel } from '@/components/portal/TomasLessons';
import { Page, Panel, Skeleton } from '@/components/portal/ui';
import { useLeadsContext } from '@/app/portal/leads/context';
import type { ChatTurn } from '@/lib/gisella';
import { FOLLOWUP_STEPS, NOTES_MAX, type GisellaSettings } from '@/lib/gisellaSettings';
import { cn } from '@/lib/utils';

interface State {
  settings: GisellaSettings;
  meta: { names: string[]; error: string | null };
  lastPaidAt: string | null;
  checks: { whatsapp: boolean; ai: boolean; blocked: boolean };
  templates: { first: string | null; followup: string | null; reminder: string | null; reminderMeet: string | null };
}
type Bools = { [K in keyof GisellaSettings]: GisellaSettings[K] extends boolean ? K : never }[keyof GisellaSettings];

const field = 'h-11 rounded-xl border border-[var(--portal-line-strong)] px-3 text-sm';
const day = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

function Toggle({ on, onChange, title, text, disabled, children }: { on: boolean; onChange: (v: boolean) => void; title: string; text: string; disabled?: string; children?: React.ReactNode }) {
  const id = useId();
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <p id={id} className="font-semibold">{title}</p>
          <p id={`${id}-t`} className="mt-0.5 text-sm text-white/65">{text}</p>
          {disabled && <p className="mt-1 text-sm font-medium">{disabled}</p>}
        </div>
        <button type="button" role="switch" aria-checked={on && !disabled} aria-labelledby={id} aria-describedby={`${id}-t`} disabled={!!disabled} onClick={() => onChange(!on)} className={cn('relative shrink-0 w-12 !min-h-0 h-7 rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed', on && !disabled ? 'bg-[var(--signal)]' : 'bg-[var(--portal-line-strong)]')}>
          <span className={cn('absolute top-1 left-1 w-5 h-5 rounded-full bg-[#fff] transition-transform', on && !disabled && 'translate-x-5')} />
        </button>
      </div>
      {on && !disabled && children && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">{children}</div>}
    </div>
  );
}

function Pick<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <label className="inline-flex flex-wrap items-center gap-2 max-w-full">
      <span>{label}</span>
      <select className={cn(field, 'max-w-full min-w-0')} value={String(value)} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
        {options.map(([v, t]) => <option key={String(v)} value={String(v)}>{t}</option>)}
      </select>
    </label>
  );
}

const hours = (from: number, to: number): [number, string][] => Array.from({ length: to - from + 1 }, (_, i) => [from + i, `${from + i}:00`]);

/** Todo lo que se puede configurar de Gisella. Se guarda con un botón y vale desde el siguiente mensaje. */
export default function GisellaPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const { refetch } = useLeadsContext();
  const [data, setData] = useState<State | null>(null);
  const [s, setS] = useState<GisellaSettings | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await crm<State>(token, '/api/gisella/settings');
      setData(d);
      setS(d.settings);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido cargar los ajustes.'); }
  }, [token]);
  useEffect(() => { if (token) load(); }, [token, load]);

  if (!s || !data) return <Page title="Gisella">{error ? <p role="alert" className="text-[var(--danger)]">{error}</p> : <><Skeleton className="h-40" /><Skeleton className="h-64" /></>}</Page>;

  const set = <K extends keyof GisellaSettings>(k: K, v: GisellaSettings[K]) => { setS({ ...s, [k]: v }); setSaved(false); };
  const flip = (k: Bools) => (v: boolean) => set(k, v);
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings);
  const save = async () => {
    if (s.paid && !data.settings.paid && !window.confirm('Los mensajes de pago los cobra Meta. Además, cada vez que salga uno habrá que esperar 30 días más para poder pasar el 646 79 90 05 a tu móvil. ¿Los activas?')) return;
    setSaving(true);
    try {
      const d = await crm<State>(token, '/api/gisella/settings', { method: 'PUT', body: s });
      setData(d);
      setS(d.settings);
      setSaved(true);
      setError('');
      await refetch();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se han podido guardar.'); }
    finally { setSaving(false); }
  };
  const missing = [!data.checks.whatsapp && 'WhatsApp no está conectado', !data.checks.ai && 'falta la clave de la IA', data.checks.blocked && 'está bloqueada en Vercel (SETTER_ENABLED)'].filter(Boolean) as string[];
  const freeFrom = data.lastPaidAt ? new Date(Date.parse(data.lastPaidAt) + 30 * 86400000).toISOString() : null;
  const needPaid = s.paid ? undefined : 'Necesita los mensajes de pago.';
  const needChat = s.chat ? undefined : 'Necesita que Gisella conteste.';
  const live = data.settings.chat;

  return (
    <Page
      title="Gisella"
      subtitle={live ? 'Encendida: contesta el WhatsApp de admisiones' : 'Apagada: no contesta a los leads'}
      width="max-w-5xl"
      actions={<button type="button" onClick={save} disabled={!dirty || saving} className="h-11 px-5 rounded-full portal-cta text-sm cursor-pointer disabled:opacity-40">{saving ? 'Guardando…' : 'Guardar'}</button>}
    >
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <p role="status" className="text-sm min-h-5">{dirty ? 'Tienes cambios sin guardar.' : saved ? 'Guardado. Vale desde el siguiente mensaje.' : ''}</p>
      {missing.length > 0 && <p className="flex gap-2 text-sm font-medium"><TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> Aunque la enciendas no podrá contestar: {missing.join(', ')}.</p>}

      <div className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[repeat(2,minmax(0,1fr))] items-start">
        <div className="space-y-5 min-w-0">
          <Panel title="Conversaciones">
            <div className="divide-y divide-[var(--portal-line)]">
              <Toggle on={s.chat} onChange={flip('chat')} title="Contestar por WhatsApp" text="Responde a quien os escribe, resuelve dudas y reserva llamadas. Si tú contestas en una conversación, ella se calla.">
                <Pick label="Cuándo" value={s.replyWhen} onChange={(v) => set('replyWhen', v)} options={[['always', 'Siempre'], ['offhours', 'Solo cuando no estáis (noches y fines de semana)']]} />
              </Toggle>
              <Toggle on={s.nudge} onChange={flip('nudge')} disabled={needChat} title="Retomar si dejan de contestar" text="Un mensaje corto para seguir la conversación. Es gratis.">
                <Pick label="Después de" value={s.nudgeHours} onChange={(v) => set('nudgeHours', v)} options={[2, 3, 4, 6, 8, 12, 18].map((n) => [n, `${n} horas`])} />
              </Toggle>
              <Toggle on={s.givePrice} onChange={flip('givePrice')} title="Dar el precio del online" text="Lo coge de la tienda. Apagado, dice que lo cuenta el equipo en la llamada." />
            </div>
          </Panel>

          <Panel title="Avisos y seguimientos">
            <Toggle on={s.manual} onChange={flip('manual')} title="Los envío yo" text="Si la conversación de WhatsApp está activa, habla Gisella y recuerda ella la llamada. Lo demás te espera en Tu día, en «Mensajes por enviar», y no sale hasta que lo envías." />
            {!s.manual && <p className="mt-4 text-sm font-medium">Apagado, Gisella los manda sola con lo que marques aquí debajo, y los de cuotas también salen solos.</p>}
          </Panel>

          {!s.manual && <Panel title="Recordatorios de llamada">
            <div className="divide-y divide-[var(--portal-line)]">
              <Toggle on={s.remindDayBefore} onChange={flip('remindDayBefore')} title="El día antes" text="A una hora normal en el país de cada persona." />
              <Toggle on={s.remindHoursBefore} onChange={flip('remindHoursBefore')} title="Unas horas antes" text="Entre 3 horas y 45 minutos antes, con el enlace de Meet si lo hay." />
              {(s.remindDayBefore || s.remindHoursBefore) && (
                <div className="pt-4 text-sm">
                  <Pick label="Por dónde" value={s.remindBy} onChange={(v) => set('remindBy', v)} options={[['auto', 'WhatsApp si se puede; si no, email'], ['both', 'WhatsApp y email'], ['email', 'Solo email']]} />
                  {!s.paid && s.remindBy !== 'email' && <p className="mt-2 text-white/65">Sin mensajes de pago, por WhatsApp solo llega a quien ha escrito en las últimas 24 horas. Al resto, por email.</p>}
                </div>
              )}
            </div>
          </Panel>}

          {!s.manual && <Panel title="Alumnos">
            <Toggle on={s.docs} onChange={flip('docs')} title="Recordar los documentos que faltan" text="Un email a quien empezó su solicitud y no la ha terminado, o tiene algo que corregir.">
              <Pick label="Cada" value={s.docsEveryDays} onChange={(v) => set('docsEveryDays', v)} options={[1, 2, 3, 5, 7, 14].map((n) => [n, n === 1 ? '1 día' : `${n} días`])} />
              <Pick label="Como máximo" value={s.docsMax} onChange={(v) => set('docsMax', v)} options={[1, 2, 3, 4, 5].map((n) => [n, n === 1 ? '1 vez' : `${n} veces`])} />
            </Toggle>
            <p className="mt-4 pt-4 border-t border-[var(--portal-line)] text-sm text-white/65">Los avisos de cuotas (3 días antes, el día del pago y si hay retraso) salen siempre por email.</p>
          </Panel>}
        </div>

        <div className="space-y-5 min-w-0">
          <Panel title="Plantillas de Meta">
            <div className="divide-y divide-[var(--portal-line)]">
              {!s.manual && <Toggle on={s.paid} onChange={flip('paid')} title="Permitir mensajes de pago" text="Son plantillas aprobadas por Meta. Hacen falta para escribir a quien no os ha escrito en las últimas 24 horas." />}
              <div className="py-4 text-sm">
                {s.paid && !s.manual ? <p className="flex gap-2 font-medium"><TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> Mientras salgan, el 646 79 90 05 no se puede pasar a tu móvil.</p>
                  : <p className="text-white/65">{freeFrom ? `El último salió el ${day(data.lastPaidAt!)}. Si no sale ninguno más, podrás sacar el número de Meta a partir del ${day(freeFrom)}.` : 'No consta ninguno enviado.'}</p>}
              </div>
              {!s.manual && <Toggle on={s.first} onChange={flip('first')} disabled={needPaid || needChat} title="Escribir la primera" text="A quien deja sus datos y no reserva la llamada.">
                <Pick label="Esperar" value={s.firstAfterMin} onChange={(v) => set('firstAfterMin', v)} options={[[20, '20 minutos'], [60, '1 hora'], [180, '3 horas'], [720, '12 horas'], [1440, '1 día']]} />
              </Toggle>}
              {!s.manual && <div className="py-4">
                <p className="font-semibold">Seguimientos a quien no contesta</p>
                <p className="mt-0.5 text-sm text-white/65">Con mensajes de pago van por WhatsApp; sin ellos, por email.</p>
                {needChat ? <p className="mt-1 text-sm font-medium">{needChat}</p> : (
                  <div className="mt-3 text-sm space-y-3">
                    <Pick label="Cuántos" value={s.followups} onChange={(v) => set('followups', v)} options={[[0, 'Ninguno'], ...FOLLOWUP_STEPS.map((_, i): [number, string] => [i + 1, i === 0 ? '1, al día siguiente' : i === 1 ? '2, al día siguiente y a los 3 días' : '3, el último a los 7 días'])]} />
                    {s.followups > 0 && (
                      <label className="flex items-start gap-2.5 cursor-pointer"><input type="checkbox" className="mt-0.5 w-5 h-5 accent-[var(--signal)]" checked={s.discard} onChange={(e) => set('discard', e.target.checked)} /><span>Si no contesta al último, descartarlo a los {s.discardAfterDays} días</span></label>
                    )}
                    {s.followups > 0 && s.discard && <Pick label="Días de espera" value={s.discardAfterDays} onChange={(v) => set('discardAfterDays', v)} options={[3, 5, 7, 14, 30].map((n) => [n, String(n)])} />}
                  </div>
                )}
              </div>}
            </div>
            <div className="mt-2 pt-4 border-t border-[var(--portal-line)] grid gap-3 text-sm">
              <p className="font-semibold">Cuál sale propuesta en cada caso</p>
              {([['templateReminder', 'Recordatorio de llamada', data.templates.reminder], ['templateReminderMeet', 'Recordatorio con videollamada', data.templates.reminderMeet], ['templateFollowup', 'Seguimiento', data.templates.followup], ['templateFirst', 'Primer mensaje', data.templates.first], ['templateMissed', 'No contestó a la llamada', null]] as const).map(([k, label, env]) => {
                const usual = env ? `La de siempre (${env})` : 'Ninguna';
                return (
                  <label key={k} className="grid gap-1"><span>{label}</span>
                    {data.meta.error
                      ? <input className={cn(field, 'w-full')} value={s[k]} onChange={(e) => set(k, e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder={env || 'Sin plantilla'} />
                      : <select className={cn(field, 'w-full')} value={s[k]} onChange={(e) => set(k, e.target.value)}><option value="">{usual}</option>{[...new Set([...(s[k] ? [s[k]] : []), ...data.meta.names])].map((n) => <option key={n} value={n}>{n}{data.meta.names.includes(n) ? '' : ' (no aprobada)'}</option>)}</select>}
                    {!data.meta.error && !s[k] && env && !data.meta.names.includes(env) && <span className="font-medium text-[var(--danger)]">«{env}» no aparece entre las aprobadas en Meta. Elige otra.</span>}
                  </label>
                );
              })}
              {data.meta.error ? (
                <>
                  <p className="font-medium">No se han podido leer tus plantillas de Meta: {data.meta.error}. Se pueden enviar igual, pero sin ver el texto antes.</p>
                  <label className="grid gap-1"><span>Identificador de la cuenta de WhatsApp Business</span><input inputMode="numeric" className={cn(field, 'w-full')} value={s.wabaId} onChange={(e) => set('wabaId', e.target.value.replace(/\D/g, ''))} placeholder="Está en WhatsApp Manager, en Configuración" /></label>
                </>
              ) : <p className="text-white/65">{data.meta.names.length === 1 ? 'Hay 1 plantilla aprobada' : `Hay ${data.meta.names.length} plantillas aprobadas`} en Meta. Al enviar puedes cambiar a cualquiera de ellas.</p>}
            </div>
          </Panel>

          {!s.manual && <Panel title="Horario para escribir ella">
            <div className="grid gap-4 text-sm">
              <div className="flex flex-wrap gap-3">
                <Pick label="No escribe desde las" value={s.quietFrom} onChange={(v) => set('quietFrom', v)} options={hours(18, 23)} />
                <Pick label="hasta las" value={s.quietTo} onChange={(v) => set('quietTo', v)} options={hours(6, 12)} />
              </div>
              <label className="flex items-center gap-2.5 min-h-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-[var(--signal)]" checked={s.weekends} onChange={(e) => set('weekends', e.target.checked)} /> También en fin de semana</label>
              <p className="text-white/65">En la hora de cada persona. Si alguien le escribe, contesta a cualquier hora.</p>
            </div>
          </Panel>}
        </div>
      </div>

      <div className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[repeat(2,minmax(0,1fr))] items-start">
        <Panel title="Cómo habla">
          <div className="grid gap-4">
            {([['notes', 'Indicaciones para ella', 'Pregunta siempre si puede vivir en Madrid antes de hablar del presencial.'], ['avoid', 'Lo que no debe decir', 'No menciones a otras escuelas.']] as const).map(([k, label, ph]) => (
              <label key={k} className="grid gap-1.5 text-sm"><span className="font-semibold">{label}</span><textarea rows={5} maxLength={NOTES_MAX} value={s[k]} onChange={(e) => set(k, e.target.value)} placeholder={`Por ejemplo: ${ph}`} className="rounded-xl border px-3.5 py-3 text-[15px] leading-relaxed resize-y" /></label>
            ))}
          </div>
        </Panel>
        <TryIt token={token} settings={s} />
      </div>
      {token && <Panel title="Plantillas para cada situación"><TemplateLibrary token={token} /></Panel>}
      {token && <Panel title="Lo que aprende de sus conversaciones"><LessonsPanel token={token} /></Panel>}
    </Page>
  );
}

/** Conversación de prueba con los ajustes que hay en pantalla, aunque no estén guardados. */
function TryIt({ token, settings }: { token?: string; settings: GisellaSettings }) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    const next: ChatTurn[] = [...turns, { role: 'user', text }];
    setTurns(next);
    setDraft('');
    setBusy(true);
    setError('');
    try {
      const r = await crm<{ text: string }>(token, '/api/gisella/try', { method: 'POST', body: { turns: next, settings } });
      setTurns([...next, { role: 'assistant', text: r.text }]);
    } catch (err) {
      setTurns(turns);
      setDraft(text);
      setError(err instanceof Error ? err.message : 'No ha podido contestar.');
    } finally { setBusy(false); }
  };
  return (
    <Panel title="Pruébala antes de encenderla">
      <p className="text-sm text-white/65">Escribe como si fueras un lead. Usa los ajustes que ves aquí, aunque no los hayas guardado. No envía nada.</p>
      <div className="mt-4 min-h-40 max-h-96 overflow-y-auto flex flex-col gap-2" aria-live="polite">
        {turns.map((t, i) => <p key={i} className={cn('pn-bubble whitespace-pre-wrap break-words', t.role === 'user' ? 'pn-bubble-in' : 'pn-bubble-ai')}>{t.text}</p>)}
        {busy && <p role="status" className="text-sm text-white/65">Gisella está escribiendo…</p>}
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      </div>
      <form onSubmit={send} className="mt-4 flex gap-2">
        <label htmlFor="try-g" className="sr-only">Mensaje de prueba</label>
        <input id="try-g" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder="Hola, ¿cuánto cuesta el online?" className="flex-1 min-w-0 h-11 rounded-full border px-4 text-sm" />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Enviar mensaje de prueba" className="w-11 h-11 shrink-0 rounded-full portal-cta grid place-items-center cursor-pointer disabled:opacity-40"><ArrowUp className="w-5 h-5" aria-hidden="true" /></button>
      </form>
      {turns.length > 0 && <button type="button" onClick={() => { setTurns([]); setError(''); }} className="mt-2 min-h-10 text-sm font-medium text-[var(--signal)] cursor-pointer">Empezar otra prueba</button>}
    </Panel>
  );
}
