/** La «Solicitud de inscripción» de IDESIE: sus preguntas, qué es obligatorio y cómo se limpia. Pura, sin red. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const ROWS = 3;

export interface EnrolForm {
  firstName: string; lastName: string; address: string; city: string; email: string; idNumber: string; nationality: string;
  birthPlace: string; birthDate: string; phone: string; mobile: string;
  studies: { institution: string; title: string; year: string; grade: string }[];
  extra: string;
  languages: { language: string; spoken: string; written: string }[];
  languageCert: string; languageUse: string;
  experience: string;
  place: string; signature: string; accept: boolean;
}
export type TextKey = { [K in keyof EnrolForm]: EnrolForm[K] extends string ? K : never }[keyof EnrolForm];

export const PERSONAL: { key: TextKey; label: string; max: number; required?: boolean; type?: 'email' | 'tel' | 'date'; auto?: string }[] = [
  { key: 'firstName', label: 'Nombre', max: 60, required: true, auto: 'given-name' },
  { key: 'lastName', label: 'Apellidos', max: 80, required: true, auto: 'family-name' },
  { key: 'address', label: 'Dirección', max: 120, required: true, auto: 'street-address' },
  { key: 'city', label: 'Código postal y población', max: 60, required: true },
  { key: 'email', label: 'Email', max: 120, required: true, type: 'email', auto: 'email' },
  { key: 'idNumber', label: 'DNI o pasaporte', max: 30, required: true },
  { key: 'nationality', label: 'Nacionalidad', max: 40, required: true },
  { key: 'birthPlace', label: 'Lugar de nacimiento', max: 60, required: true },
  { key: 'birthDate', label: 'Fecha de nacimiento', max: 10, required: true, type: 'date', auto: 'bday' },
  { key: 'mobile', label: 'Teléfono móvil', max: 30, required: true, type: 'tel', auto: 'tel' },
  { key: 'phone', label: 'Otro teléfono de contacto', max: 30, type: 'tel' },
];
export const LONG: Record<'extra' | 'languageCert' | 'languageUse' | 'experience', number> = { extra: 500, languageCert: 220, languageUse: 260, experience: 2200 };

const text = (v: unknown, max: number, lines = false) => {
  const s = typeof v === 'string' ? v.replace(/\r/g, '') : '';
  return (lines ? s.replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')).trim().slice(0, max);
};
const rows = <T>(v: unknown, f: (r: any) => T): T[] => Array.from({ length: ROWS }, (_, i) => f(Array.isArray(v) ? (v[i] ?? {}) : {}));
const level = (v: unknown) => ((LEVELS as readonly unknown[]).includes(v) ? (v as string) : '');

/** Solo lo que se pregunta, recortado a lo que cabe en el documento. */
export function cleanForm(input: unknown): EnrolForm {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const personal = Object.fromEntries(PERSONAL.map((f) => [f.key, text(b[f.key], f.max)])) as Pick<EnrolForm, 'firstName'>;
  return {
    ...(personal as unknown as EnrolForm),
    studies: rows(b.studies, (r) => ({ institution: text(r?.institution, 90), title: text(r?.title, 80), year: text(r?.year, 12), grade: text(r?.grade, 12) })),
    extra: text(b.extra, LONG.extra, true),
    languages: rows(b.languages, (r) => ({ language: text(r?.language, 24), spoken: level(r?.spoken), written: level(r?.written) })),
    languageCert: text(b.languageCert, LONG.languageCert, true),
    languageUse: text(b.languageUse, LONG.languageUse, true),
    experience: text(b.experience, LONG.experience, true),
    place: text(b.place, 50),
    signature: text(b.signature, 160),
    accept: b.accept === true,
  };
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const realDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

export const FORM_STEPS = ['Datos personales', 'Estudios', 'Idiomas', 'Experiencia', 'Firma'] as const;

/** Lo que falta en cada paso (0 a 4). Vacío: se puede firmar. */
export function formErrors(f: EnrolForm, today: string): { step: number; field: string; message: string }[] {
  const out: { step: number; field: string; message: string }[] = [];
  const add = (step: number, field: string, message: string) => out.push({ step, field, message });
  for (const x of PERSONAL) if (x.required && !f[x.key]) add(0, x.key, `Falta: ${x.label.replace(/^(?!DNI)\p{L}/u, (c) => c.toLowerCase())}.`);
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email)) add(0, 'email', 'Escribe un email válido.');
  if (f.birthDate && (!realDay(f.birthDate) || f.birthDate < '1920-01-01' || f.birthDate > `${Number(today.slice(0, 4)) - 16}${today.slice(4)}`)) add(0, 'birthDate', 'Revisa la fecha de nacimiento.');
  if (!f.studies.some((s) => s.institution && s.title)) add(1, 'studies', 'Escribe al menos una universidad y tu título.');
  f.languages.forEach((l, i) => { if (l.language && (!l.spoken || !l.written)) add(2, `languages-${i}`, `Elige tu nivel de ${l.language}.`); });
  if (!f.place) add(4, 'place', 'Escribe desde qué ciudad firmas.');
  if (!f.signature) add(4, 'signature', 'Escribe tu nombre y apellidos para firmar.');
  else if (plain(f.signature) !== plain(`${f.firstName} ${f.lastName}`)) add(4, 'signature', 'La firma tiene que ser tu nombre y apellidos, como en los datos personales.');
  if (!f.accept) add(4, 'accept', 'Marca la declaración para poder firmar.');
  return out;
}

export const DECLARATION = 'Declaro que toda la información contenida en este documento responde a la verdad y para que a los efectos oportunos así conste firmo en el tiempo y lugar indicados.';
export const LEGAL = [
  'La empresa IDESIE BUSINESS SCHOOL SL, con CIF B86142510 y domicilio en San Aquilino, 13, Local, 28029 Madrid, le informa que la finalidad de los datos recogidos es el mantenimiento de la relación vinculante, en base a su consentimiento, procediendo éstos del propio interesado titular de los datos. Sus datos no serán cedidos ni comunicados a terceras empresas.',
  'Puede acceder, rectificar y suprimir sus datos, portabilidad de los datos, limitación u oposición a su tratamiento, derecho a no ser objeto de decisiones automatizadas, así como a obtener información clara y transparente sobre el tratamiento de sus datos. Si entiende que sus derechos se han visto menoscabados, puede presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD).',
];
