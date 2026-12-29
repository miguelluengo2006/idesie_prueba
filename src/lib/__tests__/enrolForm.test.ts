import { writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { LONG, PERSONAL, cleanForm, formErrors } from '../enrolForm';
import { enrolPdf } from '../enrolPdf';
import { PROGRAMS, modalityOf, programIdOf, validateApplicationForm, type ProgramId } from '../students';

const today = '2026-12-29';
const full = {
  firstName: 'Łucía', lastName: 'Muñoz Peñalver', address: 'Calle de la Prueba, 12, 3.º B', city: '28029 Madrid', email: 'lucia@example.com', idNumber: 'X0000000T', nationality: 'Española', birthPlace: 'Bogotá', birthDate: '1999-02-03', phone: '', mobile: '+34 600 000 000',
  studies: [{ institution: 'Universidad de Ejemplo', title: 'Arquitectura', year: '2022', grade: '7,8' }], languages: [{ language: 'Inglés', spoken: 'B2', written: 'C1' }],
  extra: 'Curso de Revit', languageCert: 'First Certificate', languageUse: 'Sí, a diario', experience: '2022-2024: Estudio de Ejemplo.\nArquitecta junior.', place: 'Madrid', signature: 'lucia munoz  penalver'.replace('lucia', 'Łucía'), accept: true,
};
const fields = (o: object) => formErrors(cleanForm({ ...full, ...o }), today).map((e) => e.field);

describe('solicitud de inscripción', () => {
  it('completa no tiene errores; vacía pide lo obligatorio y la firma', () => {
    expect(fields({})).toEqual([]);
    const e = formErrors(cleanForm(null), today).map((x) => x.field);
    expect(e).toEqual([...PERSONAL.filter((p) => p.required).map((p) => p.key), 'studies', 'place', 'signature', 'accept']);
  });
  it('comprueba email, fechas, idiomas y que firme quien la rellena', () => {
    expect(fields({ email: 'nada' })).toEqual(['email']);
    for (const birthDate of ['1999-02-31', '2020-01-01', '1800-01-01']) expect(fields({ birthDate })).toEqual(['birthDate']);
    expect(fields({ languages: [{ language: 'Inglés', spoken: 'Z9', written: 'C1' }] })).toEqual(['languages-0']);
    expect(fields({ signature: 'Otra Persona' })).toEqual(['signature']);
  });
  it('recorta y descarta lo que no se pregunta', () => {
    const f = cleanForm({ ...full, experience: 'x'.repeat(9999), otra: 1, studies: 'no' });
    expect(f.experience).toHaveLength(LONG.experience);
    expect('otra' in f).toBe(false);
    expect(f.studies).toHaveLength(3);
  });
  it('genera el PDF de cada máster, también con todo lleno', async () => {
    const big = cleanForm({ ...full, studies: [0, 1, 2].map(() => ({ institution: 'Universidad '.repeat(8), title: 'Ingeniería de caminos '.repeat(4), year: '2015-2020', grade: 'Notable 8,5' })), extra: 'Posgrado en obra civil. '.repeat(40), experience: 'Empresa de ejemplo, sector construcción. '.repeat(80), languageCert: 'Título oficial 😀 '.repeat(20), languageUse: 'A diario con clientes. '.repeat(20), address: 'Avenida larguísima '.repeat(8) });
    for (const p of Object.keys(PROGRAMS) as ProgramId[]) {
      const pdf = await enrolPdf(p === 'mbbe' ? big : cleanForm(full), p, new Date('2026-12-29T17:00:00Z'));
      expect((await PDFDocument.load(pdf)).getPageCount()).toBe(8);
      if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${p}.pdf`, pdf);
    }
  });
});

describe('másteres', () => {
  it('cada uno se reconoce por su nombre y las convocatorias son solo del MBIM', () => {
    for (const [id, x] of Object.entries(PROGRAMS)) expect(programIdOf(x.program)).toBe(id);
    expect(modalityOf(PROGRAMS.mbbe.program)).toBe('presencial');
    const v = (o: object) => { const r = validateApplicationForm({ name: 'Ana Ruiz', email: 'a@example.com', phone: '+34600000000', cohortId: '11111111-1111-4111-8111-111111111111', ...o }); return 'values' in r ? [r.values.program, !!r.values.cohortId] : r.error; };
    expect([v({ program: 'mbbe' }), v({ program: 'mbim' }), v({ modality: 'online' }), v({ program: 'otro' })]).toEqual([['mbbe', false], ['mbim', true], ['mbim-online', false], ['mbim', true]]);
  });
});
