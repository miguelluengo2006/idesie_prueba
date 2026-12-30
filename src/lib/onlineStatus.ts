/**
 * ¿Está abierto el Máster BIM Online? Es el único interruptor: con false no se puede comprar ni pedir plaza, la web lo
 * anuncia como «Próximamente» con lista de espera y Gisella no lo vende. Al abrirlo, poner true y publicar.
 */
export const ONLINE_OPEN: boolean = false;

export const WAITLIST_HREF = '/landing?modalidad=online#inscripcion';

type WithAnswers = { answers?: any };
/** Le interesa el online, por lo que dijo hablando o, si no, por lo que pidió en el formulario. */
export const wantsOnline = (l: WithAnswers): boolean => {
  const said = l.answers?.setter?.modalidad;
  return said ? said === 'online' : /online/i.test(l.answers?.needs?.[0] || '');
};
/** Está en la lista de espera: ya sabe que no está abierto, así que no se le insiste ni se le descarta. */
export const onWaitlist = (l: WithAnswers): boolean => !ONLINE_OPEN && l.answers?.waitlist === 'online';
