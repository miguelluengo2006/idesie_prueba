import { describe, expect, it } from 'vitest';
import {
  canSubmit,
  currentDocFor,
  docsProgress,
  isOwnUploadPath,
  isPaymentReference,
  leadStatusFor,
  parseEurToCents,
  paymentReference,
  paymentsSummary,
  safeFileName,
  uploadPath,
  validateApplicationForm,
  validateUpload,
  type DocRequirement,
  type StudentDocument,
  type StudentPayment,
} from '@/lib/students';

const APP = '3f2a9c1e-0b4d-4e5f-8a7b-1c2d3e4f5a6b';
const req = (id: string, required = true, active = true): DocRequirement => ({ id, label: id, help: '', required, position: 0, active });
const doc = (id: string, requirement_id: string, status: StudentDocument['status'], created_at = '2026-12-01T10:00:00Z'): StudentDocument => ({
  id, requirement_id, label: requirement_id, file_name: 'a.pdf', mime: 'application/pdf', size_bytes: 100, status, review_note: '', created_at, reviewed_at: null,
});
const pay = (id: string, amount_cents: number, status: StudentPayment['status'], due_date: string | null = null): StudentPayment => ({
  id, concept: id, amount_cents, due_date, reference: 'MAT-ABCDEF12-1', status, method: null, receipt_name: null, paid_at: null, created_at: '2026-12-01T10:00:00Z',
});

describe('documentos', () => {
  it('toma el último documento no sustituido', () => {
    const docs = [doc('1', 'dni', 'replaced', '2026-12-01T00:00:00Z'), doc('2', 'dni', 'pending', '2026-12-02T00:00:00Z'), doc('3', 'dni', 'rejected', '2026-11-30T00:00:00Z')];
    expect(currentDocFor('dni', docs)?.id).toBe('2');
    expect(currentDocFor('titulo', docs)).toBeNull();
  });

  it('cuenta solo los obligatorios activos y trata el rechazado como pendiente', () => {
    const reqs = [req('dni'), req('titulo'), req('cv', false), req('viejo', true, false)];
    const p = docsProgress(reqs, [doc('1', 'dni', 'approved'), doc('2', 'titulo', 'rejected'), doc('3', 'cv', 'pending')]);
    expect(p).toMatchObject({ required: 2, uploaded: 2, approved: 1, rejected: 1, complete: false });
    expect(p.missing.map((r) => r.id)).toEqual(['titulo']);
  });

  it('sin requisitos nunca está completa', () => {
    expect(docsProgress([], []).complete).toBe(false);
  });

  it('solo se envía a revisión completa y en borrador o con cambios pedidos', () => {
    const done = docsProgress([req('dni')], [doc('1', 'dni', 'pending')]);
    expect(canSubmit('draft', done)).toBe(true);
    expect(canSubmit('needs_changes', done)).toBe(true);
    expect(canSubmit('submitted', done)).toBe(false);
    expect(canSubmit('draft', docsProgress([req('dni')], []))).toBe(false);
  });
});

describe('pagos', () => {
  it('resume importes sin contar los anulados', () => {
    const s = paymentsSummary([pay('a', 50000, 'paid'), pay('b', 100000, 'pending', '2026-12-01'), pay('c', 20000, 'receipt_uploaded'), pay('d', 99900, 'cancelled')], '2026-12-15');
    expect(s).toMatchObject({ totalCents: 170000, paidCents: 50000, pendingCents: 120000, overdue: 1, awaitingConfirmation: 1 });
    expect(s.next?.id).toBe('b');
  });

  it('referencia legible y válida para el webhook', () => {
    const ref = paymentReference(APP, 2);
    expect(ref).toBe('MAT-3F2A9C1E-2');
    expect(isPaymentReference(ref)).toBe(true);
    expect(isPaymentReference('IDE-2026-4')).toBe(false);
  });

  it.each([
    ['1.500', 150000],
    ['1500,50', 150050],
    ['1.500,5', 150050],
    ['1500.5', 150050],
    ['2 000 €', 200000],
    [750, 75000],
  ])('importe %s', (input, cents) => expect(parseEurToCents(input)).toBe(cents));

  it.each(['', 'abc', '0', '-5', '300000', null])('rechaza %s', (input) => expect(parseEurToCents(input)).toBeNull());
});

describe('etapa del lead', () => {
  const sum = (p: StudentPayment[]) => paymentsSummary(p, '2026-12-15');
  it('sube según la solicitud y lo cobrado', () => {
    expect(leadStatusFor({ status: 'draft' }, sum([]))).toBeNull();
    expect(leadStatusFor({ status: 'submitted' }, sum([]))).toBe('admission');
    expect(leadStatusFor({ status: 'accepted' }, sum([pay('a', 100, 'paid'), pay('b', 100, 'pending')]))).toBe('enrolled');
    expect(leadStatusFor({ status: 'accepted' }, sum([pay('a', 100, 'paid')]))).toBe('paid');
    expect(leadStatusFor({ status: 'rejected' }, sum([pay('a', 100, 'paid')]))).toBeNull();
  });
});

describe('subidas', () => {
  it('rutas dentro de la carpeta de la solicitud', () => {
    const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const p = uploadPath(APP, 'doc', id, 'application/pdf');
    expect(p).toBe(`${APP}/${id}.pdf`);
    expect(isOwnUploadPath(p, APP, 'doc')).toBe(true);
    expect(isOwnUploadPath(p, APP, 'receipt')).toBe(false);
    expect(isOwnUploadPath(uploadPath(APP, 'receipt', id, 'image/png'), APP, 'receipt')).toBe(true);
    expect(isOwnUploadPath(`otra/${id}.pdf`, APP, 'doc')).toBe(false);
    expect(isOwnUploadPath(`${APP}/../x/${id}.pdf`, APP, 'doc')).toBe(false);
    expect(isOwnUploadPath(`${APP}/${id}.exe`, APP, 'doc')).toBe(false);
  });

  it('valida tamaño y tipo', () => {
    expect(validateUpload({ size: 1000, type: 'application/pdf', name: 'a.pdf' })).toBeNull();
    expect(validateUpload({ size: 0, type: 'application/pdf', name: 'a.pdf' })).toMatch(/vacío/);
    expect(validateUpload({ size: 16 * 1024 * 1024, type: 'application/pdf', name: 'a.pdf' })).toMatch(/15 MB/);
    expect(validateUpload({ size: 1000, type: 'application/zip', name: 'a.zip' })).toMatch(/PDF/);
  });

  it('nombre de archivo seguro', () => {
    expect(safeFileName('Título Máster (copia).pdf')).toBe('Titulo-Master-copia-.pdf');
    expect(safeFileName('../../etc/passwd')).toBe('etc-passwd');
    expect(safeFileName('')).toBe('documento');
  });
});

describe('formulario', () => {
  it('normaliza y valida', () => {
    const ok = validateApplicationForm({ name: ' Ana Gómez ', email: 'Ana@Mail.com ', phone: '+57 300 123 4567', cohortId: 'x' });
    expect(ok).toEqual({ values: { name: 'Ana Gómez', email: 'ana@mail.com', phone: '+57 300 123 4567', country: '', cohortId: null, modality: 'presencial', program: 'mbim' } });
    expect(validateApplicationForm({ name: 'Ana', email: 'no', phone: '123456789' })).toEqual({ error: 'Escribe un email válido.' });
    expect(validateApplicationForm({ name: 'Ana', email: 'a@b.co', phone: '12' })).toHaveProperty('error');
  });
});

describe('presencial y online en el mismo espacio', () => {
  it('cada modalidad tiene su programa y sus documentos', async () => {
    const base0 = '11111111-1111-4111-8111-111111111111';
    const { cleanDocChoices, modalityOf, programOf, reqsFor, validateApplicationForm } = await import('@/lib/students');
    expect(modalityOf(programOf('online'))).toBe('online');
    expect(modalityOf(programOf('presencial'))).toBe('presencial');
    const reqs = [{ id: 'a', modality: 'all' }, { id: 'b', modality: 'presencial' }, { id: 'c', modality: 'online' }, { id: 'd' }, { id: 'e', application_id: 'otra' }, { id: 'f', active: false }];
    const program = programOf('online');
    expect(reqsFor(reqs, { program }).map((r) => r.id)).toEqual(['a', 'c', 'd']);
    // Lo elegido para esa persona manda, en su orden y aunque ya no esté en la lista general
    expect(reqsFor(reqs, { program, doc_ids: ['f', 'b', 'x'] }).map((r) => r.id)).toEqual(['f', 'b']);
    expect(reqsFor(reqs, { program, doc_ids: [] })).toEqual([]);
    expect(cleanDocChoices([{ label: ' Visado ' }, { label: 'visado' }, { label: 'x' }, { id: base0, label: 'DNI' }, { id: base0 }])).toEqual([{ id: null, label: 'Visado', required: true }, { id: base0, label: 'DNI', required: true }]);
    expect(cleanDocChoices('no')).toBeNull();
    const base = { name: 'Ana Gómez', email: 'ana@example.com', phone: '+34 600 000 000', cohortId: '11111111-1111-4111-8111-111111111111' };
    expect(validateApplicationForm({ ...base, modality: 'online' })).toMatchObject({ values: { modality: 'online', cohortId: null } });
  });
});

import { applicationSteps } from '../students';
describe('estado de la candidatura', () => {
  const none = docsProgress([], []);
  const now = (s: Parameters<typeof applicationSteps>[0]) => applicationSteps(s, none).map((x) => x.state).join(' ');
  it('dice en qué paso está, sin mezclar los pagos', () => {
    expect(now('draft')).toBe('now todo todo');
    expect(now('needs_changes')).toBe('now todo todo');
    expect(now('submitted')).toBe('done now todo');
    expect(now('accepted')).toBe('done done done');
    expect(applicationSteps('accepted', none)[2].text).toBe('Admitido');
    expect(applicationSteps('rejected', none)[2].text).toBe('Solicitud cerrada');
    expect(applicationSteps('withdrawn', none)).toEqual([]);
    expect(JSON.stringify(applicationSteps('draft', none))).not.toContain('Pago');
  });
});

import { cleanDocChoices as choices, reqsFor as forPerson } from '../students';
describe('obligatorio según la persona', () => {
  const r = (id: string, required: boolean) => ({ id, label: id, help: '', required, position: 0, active: true });
  const list = [r('sol', true), r('cv', false), r('foto', false)];
  const doc = { id: 'd', requirement_id: 'sol', label: '', file_name: '', mime: '', size_bytes: 1, status: 'pending' as const, review_note: '', created_at: '2026-12-29', reviewed_at: null };
  const ready = (app: object, docs = [doc]) => canSubmit('draft', docsProgress(forPerson(list, { program: '', ...app }), docs));
  it('lo elegido en su ficha manda sobre la lista general', () => {
    expect(ready({})).toBe(true);
    expect(ready({}, [])).toBe(false);
    expect(ready({ doc_ids: ['sol', 'cv'], required_ids: ['sol', 'cv'] })).toBe(false);
    expect(ready({ doc_ids: ['cv', 'foto'], required_ids: [] }, [])).toBe(true);
    expect(forPerson(list, { program: '', doc_ids: ['cv'] })[0].required).toBe(false);
  });
  it('lo que manda el CRM conserva si es obligatorio', () => {
    expect(choices([{ label: 'Visado', required: false }, { label: 'Carta' }])!.map((d) => d.required)).toEqual([false, true]);
  });
});
