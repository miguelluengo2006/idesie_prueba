/**
 * Biblioteca de plantillas de WhatsApp: una por situación, con los datos de la persona ya colocados.
 * Meta tiene que aprobar cada una antes de poder usarla; se le piden desde los ajustes de Gisella.
 * Si se cambia un texto ya aprobado hay que darle otro nombre: Meta no deja reutilizarlo.
 */
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import { SITE_URL } from '@/lib/seo';

/** Lo que el CRM sabe rellenar solo. «ask» lo escribe quien envía. */
export type FillKey = 'name' | 'interest' | 'day' | 'time' | 'ask';
export type LibraryGroup = 'Primer contacto' | 'Con la llamada reservada' | 'Después de la llamada' | 'Seguimiento' | 'Admisión y alumnos';

export interface LibraryTemplate {
  name: string;
  label: string;
  /** Cuándo se usa, en una frase para el equipo */
  when: string;
  group: LibraryGroup;
  /** UTILITY: sobre algo que la persona ya ha pedido. MARKETING: para que vuelva a interesarse (Meta la cobra más cara) */
  category: 'UTILITY' | 'MARKETING';
  body: string;
  /** Un dato por hueco, en orden, con el ejemplo que pide Meta */
  vars: { key: FillKey; example: string }[];
  /** `url` puede acabar en {{1}}: el enlace propio de la videollamada o el de cambiar la llamada */
  button?: { text: string; url: string; example?: string };
  /** Solo tiene sentido con el máster online abierto (true) o cerrado (false) */
  onlineOpen?: boolean;
}

const NAME = { key: 'name', example: 'Laura' } as const;
const INTEREST = { key: 'interest', example: 'Máster BIM Online' } as const;
const DAY = { key: 'day', example: 'martes 12 de enero' } as const;
const TIME = { key: 'time', example: '17:00 (hora de Madrid)' } as const;
const BOOK = { text: 'Elegir día y hora', url: `${SITE_URL}/agendar-llamada` };
const PORTAL = { text: 'Entrar en mi espacio', url: `${SITE_URL}/alumnos?entrar=1` };
const MANAGE = { text: 'Cambiar o cancelar', url: `${SITE_URL}/llamada/{{1}}`, example: `${SITE_URL}/llamada/ejemplo` };
export const NO_MORE = 'Si no quieres más mensajes, dínoslo';

const ALL: LibraryTemplate[] = [
  { name: 'idesie_primer_contacto', label: 'Primer mensaje', when: 'Dejó sus datos y aún no habéis hablado', group: 'Primer contacto', category: 'UTILITY', vars: [NAME, INTEREST], button: BOOK,
    body: 'Hola {{1}}, te escribimos de admisiones de IDESIE. Hemos recibido tu solicitud de información sobre {{2}}. ¿Qué te gustaría saber? Puedes contestar aquí o elegir el día y la hora de una llamada.' },
  { name: 'idesie_info_presencial', label: 'Cómo es el máster presencial', when: 'Pidió información del presencial', group: 'Primer contacto', category: 'MARKETING', vars: [NAME], button: { text: 'Ver el máster', url: `${SITE_URL}/masters/mbim` },
    body: 'Hola {{1}}, te cuento cómo es el Máster BIM presencial de IDESIE: 16 meses en Madrid, con prácticas remuneradas en una empresa por la mañana y clase por la tarde. ¿Qué te gustaría que te explicáramos primero?' },
  { name: 'idesie_online_espera', onlineOpen: false, label: 'El online aún no está abierto', when: 'Pregunta por el online. Queda en la lista de espera', group: 'Primer contacto', category: 'UTILITY', vars: [NAME], button: { text: 'Ver el presencial', url: `${SITE_URL}/masters/mbim` },
    body: 'Hola {{1}}, gracias por preguntar por el Máster BIM Online de IDESIE. Todavía no está abierto. Te apuntamos en la lista y te avisamos por aquí en cuanto abra. Si puedes venir a Madrid, el presencial sí tiene la inscripción abierta.' },
  { name: 'idesie_info_online', onlineOpen: true, label: 'Cómo es el máster online', when: 'Pidió información del online', group: 'Primer contacto', category: 'MARKETING', vars: [NAME], button: { text: 'Ver el máster', url: `${SITE_URL}/masters/mbim-online` },
    body: 'Hola {{1}}, te cuento cómo es el Máster BIM Online de IDESIE: 12 meses, a tu ritmo, con sesiones en directo y de 15 a 20 horas a la semana. ¿Qué te gustaría que te explicáramos primero?' },

  { name: 'idesie_llamada_confirmada', label: 'Llamada confirmada', when: 'Acaba de reservar la llamada', group: 'Con la llamada reservada', category: 'UTILITY', vars: [NAME, DAY, TIME], button: MANAGE,
    body: 'Hola {{1}}, tu llamada con admisiones de IDESIE está confirmada para el {{2}} a las {{3}}. Si te surge algo, puedes cambiarla o cancelarla con el botón.' },
  { name: 'idesie_llamada_recordatorio', label: 'Recordatorio de la llamada', when: 'La tiene en las próximas horas o mañana', group: 'Con la llamada reservada', category: 'UTILITY', vars: [NAME, DAY, TIME], button: MANAGE,
    body: 'Hola {{1}}, te recordamos tu llamada con admisiones de IDESIE: el {{2}} a las {{3}}. ¿Te sigue viniendo bien? Si necesitas otra hora, cámbiala con el botón.' },
  { name: 'idesie_llamada_video', label: 'Recordatorio con el enlace de la videollamada', when: 'Tiene la llamada por Google Meet', group: 'Con la llamada reservada', category: 'UTILITY', vars: [NAME, DAY, TIME], button: { text: 'Entrar en la llamada', url: 'https://meet.google.com/{{1}}', example: 'https://meet.google.com/abc-defg-hij' },
    body: 'Hola {{1}}, te recordamos tu videollamada con admisiones de IDESIE: el {{2}} a las {{3}}. Cuando llegue la hora, entra con el botón.' },
  { name: 'idesie_llamada_hoy', label: 'La llamada es hoy', when: 'Mismo día de la llamada', group: 'Con la llamada reservada', category: 'UTILITY', vars: [NAME, TIME], button: MANAGE,
    body: 'Hola {{1}}, hoy tienes tu llamada con admisiones de IDESIE a las {{2}}. Si hay algo que quieras preguntar, tenlo a mano y lo vemos.' },
  { name: 'idesie_llamada_reprogramar', label: 'Tenemos que cambiar la hora', when: 'No podéis hacer la llamada a esa hora', group: 'Con la llamada reservada', category: 'UTILITY', vars: [NAME, DAY, TIME], button: { ...MANAGE, text: 'Elegir otra hora' },
    body: 'Hola {{1}}, no vamos a poder hacer tu llamada con IDESIE del {{2}} a las {{3}}. Sentimos el cambio. Elige con el botón la hora que mejor te venga o dinos por aquí cuándo puedes.' },

  { name: 'idesie_no_contesto', label: 'Te hemos llamado y no contestaste', when: 'Le habéis llamado sin suerte', group: 'Después de la llamada', category: 'UTILITY', vars: [NAME], button: BOOK,
    body: 'Hola {{1}}, te hemos llamado de admisiones de IDESIE por tu solicitud y no hemos podido hablar contigo. ¿Cuándo te viene bien? Contéstanos aquí o elige tú el día y la hora.' },
  { name: 'idesie_no_asistio', label: 'No se presentó a su llamada', when: 'Tenía llamada reservada y no apareció', group: 'Después de la llamada', category: 'UTILITY', vars: [NAME, DAY], button: BOOK,
    body: 'Hola {{1}}, teníamos una llamada con IDESIE el {{2}} y no hemos podido hablar. No pasa nada: elige otro momento con el botón o dinos por aquí qué día te viene bien.' },
  { name: 'idesie_despues_llamada', label: 'Después de hablar', when: 'Ya habéis tenido la llamada', group: 'Después de la llamada', category: 'UTILITY', vars: [NAME, INTEREST],
    body: 'Hola {{1}}, gracias por la llamada con IDESIE. ¿Te ha quedado alguna duda sobre {{2}}? Escríbenos por aquí y, si quieres seguir adelante, te decimos cuál es el siguiente paso.' },

  { name: 'idesie_seguimiento', label: 'Seguimiento', when: 'No contesta desde hace unos días', group: 'Seguimiento', category: 'MARKETING', vars: [NAME, INTEREST], button: BOOK,
    body: 'Hola {{1}}, te escribimos de IDESIE por si te quedó alguna duda sobre {{2}}. Pregúntanos por aquí lo que quieras o, si prefieres hablarlo, elige el día y la hora de una llamada.' },
  { name: 'idesie_sin_respuesta', label: 'Perdona, no te contestamos', when: 'Os escribió y se quedó sin respuesta', group: 'Seguimiento', category: 'UTILITY', vars: [NAME, INTEREST],
    body: 'Hola {{1}}, perdona que no te hayamos contestado antes. Seguimos con tu consulta sobre {{2}}. ¿Qué necesitas saber? Te respondemos por aquí.' },
  { name: 'idesie_ultimo_mensaje', label: 'Último mensaje', when: 'Ya le habéis insistido y no contesta', group: 'Seguimiento', category: 'MARKETING', vars: [NAME, INTEREST],
    body: 'Hola {{1}}, no queremos molestarte. ¿Te sigue interesando {{2}} o lo dejamos para otro momento? Con un sí o un no nos vale. Si más adelante quieres retomarlo, aquí estamos.' },
  { name: 'idesie_retomar', label: 'Retomar después de un tiempo', when: 'Se interesó hace más de un mes', group: 'Seguimiento', category: 'MARKETING', vars: [NAME, INTEREST], button: BOOK,
    body: 'Hola {{1}}, hace un tiempo nos preguntaste por {{2}} en IDESIE. ¿Sigues dándole vueltas? Si quieres, te contamos cómo está ahora y resolvemos lo que necesites.' },
  { name: 'idesie_proximo_inicio', label: 'Próxima fecha de inicio', when: 'Se acerca una convocatoria. La fecha la escribes tú', group: 'Seguimiento', category: 'MARKETING', vars: [NAME, INTEREST, { key: 'ask', example: '4 de octubre' }], button: BOOK,
    body: 'Hola {{1}}, el próximo inicio de {{2}} en IDESIE es el {{3}}. Si quieres empezar con ese grupo, hablamos y vemos tu caso. ¿Te viene bien una llamada?' },

  { name: 'idesie_acceso_portal', label: 'Entra en tu espacio de alumno', when: 'Ya le habéis invitado al portal', group: 'Admisión y alumnos', category: 'UTILITY', vars: [NAME], button: PORTAL,
    body: 'Hola {{1}}, ya tienes tu espacio de alumno de IDESIE. Desde ahí rellenas tu solicitud, subes tus documentos y ves cómo va. Entra con el mismo email que nos diste.' },
  { name: 'idesie_documentos', label: 'Faltan documentos', when: 'Tiene la solicitud a medias', group: 'Admisión y alumnos', category: 'UTILITY', vars: [NAME], button: PORTAL,
    body: 'Hola {{1}}, para seguir con tu solicitud en IDESIE nos falta algo de tu documentación. En tu espacio de alumno ves qué es y lo puedes subir desde el móvil. Si tienes dudas, contéstanos aquí.' },
  { name: 'idesie_solicitud_recibida', label: 'Solicitud recibida', when: 'La ha enviado y la estáis revisando', group: 'Admisión y alumnos', category: 'UTILITY', vars: [NAME], button: PORTAL,
    body: 'Hola {{1}}, hemos recibido tu solicitud de admisión en IDESIE y la estamos revisando. Te avisaremos en cuanto tengamos una respuesta. Puedes ver cómo va en tu espacio de alumno.' },
  { name: 'idesie_admitido', label: 'Admitido', when: 'Habéis aceptado su solicitud', group: 'Admisión y alumnos', category: 'UTILITY', vars: [NAME, INTEREST], button: PORTAL,
    body: 'Enhorabuena, {{1}}: tu solicitud para {{2}} en IDESIE está aceptada. En tu espacio de alumno tienes los siguientes pasos. Si quieres que lo veamos juntos, contéstanos aquí.' },
  { name: 'idesie_pago_pendiente', label: 'Pago pendiente', when: 'Está admitido y le falta pagar', group: 'Admisión y alumnos', category: 'UTILITY', vars: [NAME], button: PORTAL,
    body: 'Hola {{1}}, tienes un pago pendiente en tu espacio de alumno de IDESIE, en el apartado Pagos. Si ya lo has hecho o necesitas ayuda, contéstanos aquí.' },
];

export const LIBRARY = ALL.filter((t) => t.onlineOpen === undefined || t.onlineOpen === ONLINE_OPEN);
/** Las que ahora no se deben enviar, aunque Meta las tenga aprobadas. */
export const RETIRED = ALL.filter((t) => !LIBRARY.includes(t)).map((t) => t.name);

export const libraryByName = (name: string) => LIBRARY.find((t) => t.name === name);
export const footerOf = (t: LibraryTemplate) => (t.category === 'MARKETING' ? NO_MORE : 'Admisiones de IDESIE');

/** Los huecos de cada plantilla de la biblioteca, con los datos de una persona. Lo que no se sabe queda vacío. */
export const libraryFills = (known: Partial<Record<FillKey, string>>): Record<string, string[]> =>
  Object.fromEntries(LIBRARY.map((t) => [t.name, t.vars.map((v) => known[v.key] || '')]));

export const libraryPreview = (t: LibraryTemplate) => t.body.replace(/\{\{(\d+)\}\}/g, (_, n) => t.vars[Number(n) - 1].example);

/** Lo que se manda a Meta para que la apruebe. */
export function metaPayload(t: LibraryTemplate, language = 'es') {
  return {
    name: t.name, language, category: t.category,
    components: [
      { type: 'BODY', text: t.body, example: { body_text: [t.vars.map((v) => v.example)] } },
      { type: 'FOOTER', text: footerOf(t) },
      ...(t.button ? [{ type: 'BUTTONS', buttons: [{ type: 'URL', text: t.button.text, url: t.button.url, ...(t.button.example ? { example: [t.button.example] } : {}) }] }] : []),
    ],
  };
}

export type LibraryStatus = 'approved' | 'pending' | 'rejected' | 'paused' | 'none';
export const statusOf = (meta: string | undefined): LibraryStatus =>
  !meta ? 'none' : meta === 'APPROVED' ? 'approved' : ['PENDING', 'IN_APPEAL', 'PENDING_DELETION'].includes(meta) ? 'pending' : meta === 'REJECTED' ? 'rejected' : 'paused';
