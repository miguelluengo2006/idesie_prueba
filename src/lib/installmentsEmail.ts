import { esc } from '@/lib/emailTemplates';
import { formatEur } from '@/lib/shop';
import { CONTACT } from '@/lib/bim';
import { NOTICE, closeDate, formatDay, hasInitial, type Installment, type PlanAccess } from '@/lib/installments';

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
export interface PlanMail { subject: string; html: string; text: string }

function layout(title: string, paragraphs: string[], button: { label: string; url: string }): { html: string; text: string } {
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#e9f0fc;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0a1f44;padding:24px 28px;font:700 22px ${FONT};color:#ffffff">idesie<span style="color:#7db4ff">.</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font:700 22px/1.3 ${FONT};color:#0a1f44">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font:15px/1.6 ${FONT};color:#0a1f44">${esc(p)}</p>`).join('')}
<p style="margin:22px 0 0"><a href="${esc(button.url)}" style="display:inline-block;background:#0063e6;color:#ffffff;text-decoration:none;font:700 15px ${FONT};padding:14px 22px;border-radius:999px">${esc(button.label)}</a></p>
<p style="margin:24px 0 0;font:14px/1.6 ${FONT};color:#3a4b6b">¿Dudas? Escríbenos a <a href="mailto:${esc(CONTACT.email)}" style="color:#0063e6">${esc(CONTACT.email)}</a> o llama al ${esc(CONTACT.phone)}.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [title, '', ...paragraphs, '', `${button.label}: ${button.url}`, '', `Dudas: ${CONTACT.email} · ${CONTACT.phone}`].join('\n');
  return { html, text };
}

type Person = { firstName: string; program: string };

export function planCreatedEmail(p: Person, list: Pick<Installment, 'position' | 'amountCents' | 'dueDate'>[], url: string): PlanMail {
  const one = list.length === 1;
  const initial = hasInitial(list);
  const monthly = formatEur(list[list.length - 1].amountCents);
  return {
    subject: one ? 'Tu pago pendiente · IDESIE' : 'Tu plan de cuotas · IDESIE',
    ...layout(
      `Hola, ${p.firstName}. ${one ? 'Aquí tienes tu pago pendiente' : 'Este es tu plan de cuotas'}`,
      [
        one
          ? `Te queda un pago de ${formatEur(list[0].amountCents)} para el ${p.program}, con fecha ${formatDay(list[0].dueDate)}.`
          : initial
            ? `El ${p.program} queda en un pago inicial de ${formatEur(list[0].amountCents)} y ${list.length - 1} cuotas mensuales de ${monthly}. En total, ${formatEur(list.reduce((s, i) => s + i.amountCents, 0))}. El pago inicial es el ${formatDay(list[0].dueDate)} y la primera cuota, el ${formatDay(list[1].dueDate)}.`
            : `El ${p.program} queda en ${list.length} cuotas mensuales de ${monthly}. La primera es el ${formatDay(list[0].dueDate)}.`,
        `Cuando recibamos ${one ? 'el pago' : initial ? 'el pago inicial' : 'la primera cuota'} te daremos acceso al curso.`,
        'Guarda este enlace: desde ahí pagas y ves lo que te queda.',
      ],
      { label: one ? 'Ver y pagar' : 'Ver mis cuotas', url }
    ),
  };
}

export function noticeEmail(kind: number, p: Person & { access: PlanAccess; count: number; name?: string }, i: Installment, url: string): PlanMail | null {
  const eur = formatEur(i.amountCents);
  const masc = p.count === 1 || p.name === 'Pago inicial';
  const what = p.count === 1 ? 'tu pago' : p.name ? `tu ${p.name.toLowerCase()}` : `tu cuota ${i.position} de ${p.count}`;
  const button = { label: `Pagar ${eur}`, url };
  const close = formatDay(closeDate(i));
  // Quien aún no tiene acceso no puede perderlo
  const consequence = p.access === 'open' ? `Si no lo recibimos antes del ${close}, ese día se pausará tu acceso al curso. Tus notas y tu progreso se guardan.` : 'En cuanto lo recibamos te damos acceso al curso.';
  const already = 'Si ya has pagado, pulsa «Ya he pagado» en esa misma página y lo revisamos.';
  switch (kind) {
    case NOTICE.upcoming:
      return { subject: `El ${formatDay(i.dueDate)} vence ${what}`, ...layout(`Hola, ${p.firstName}. Se acerca ${what}`, [`Son ${eur} y vence el ${formatDay(i.dueDate)}. Puedes pagarla ya si te viene mejor.`.replace('pagarla', masc ? 'pagarlo' : 'pagarla')], button) };
    case NOTICE.due:
      return { subject: `Hoy vence ${what}`, ...layout(`Hola, ${p.firstName}. Hoy vence ${what}`, [`Son ${eur}. Se paga en un par de minutos desde este enlace.`], button) };
    case NOTICE.late:
      return { subject: `No hemos recibido ${what}`, ...layout(`Hola, ${p.firstName}. No hemos recibido ${what}`, [`Eran ${eur} y vencía el ${formatDay(i.dueDate)}.`, consequence, already, 'Si tienes algún problema para pagar, responde a este correo y lo vemos contigo.'], button) };
    case NOTICE.last:
      return { subject: `Último aviso: ${what} sigue pendiente`, ...layout(`${p.firstName}, ${what} sigue pendiente`, [`Son ${eur}, con vencimiento el ${formatDay(i.dueDate)}.`, consequence, already, 'Si necesitas unos días más, responde a este correo antes de esa fecha.'], button) };
    default:
      return null;
  }
}

export function accessClosedEmail(p: Person, i: Installment, url: string): PlanMail {
  return {
    subject: 'Tu acceso al curso está en pausa · IDESIE',
    ...layout(`${p.firstName}, hemos pausado tu acceso al curso`, [`Sigue pendiente un pago de ${formatEur(i.amountCents)} que vencía el ${formatDay(i.dueDate)}.`, 'Tus notas y tu progreso están guardados. Cuando te pongas al día, volvemos a abrirte el curso.'], { label: `Pagar ${formatEur(i.amountCents)}`, url }),
  };
}

export function installmentPaidEmail(p: Person & { count: number; name?: string }, i: Installment, next: Installment | null, url: string): PlanMail {
  return {
    subject: p.count === 1 || !next ? 'Pago recibido: ya está todo pagado · IDESIE' : p.name === 'Pago inicial' ? 'Pago inicial recibido · IDESIE' : `${p.name ?? `Cuota ${i.position} de ${p.count}`} recibida · IDESIE`,
    ...layout(`Gracias, ${p.firstName}. Hemos recibido tu pago`, [
      `Importe: ${formatEur(i.amountCents)}. Programa: ${p.program}.`,
      next ? `La siguiente cuota es de ${formatEur(next.amountCents)} y vence el ${formatDay(next.dueDate)}.` : 'Has completado todos los pagos.',
    ], { label: p.count === 1 ? 'Ver mi pago' : 'Ver mis cuotas', url }),
  };
}
