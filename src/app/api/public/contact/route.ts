import { getClientIp, reportSuspicious } from '@/lib/security';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit, isValidEmail, sanitizeString } from '@/lib/validation';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { leadAlertText, sendTelegram } from '@/lib/telegram';
import { leadAckEmail, waitlistEmail, leadEmail } from '@/lib/emailTemplates';
import { VAT_LABEL, WELCOME_PACK, welcomeSpots } from '@/lib/packs';
import { sanitizeAnswers } from '@/lib/booking';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import { programFromInterest, quizSummary, sanitizeQuiz, type Quiz } from '@/lib/enroll';
import { upsertContacts } from '@/lib/crmServer';
import { leadToken, sendCapiEvent } from '@/lib/metaCapi';
import { phoneKey } from '@/lib/leadActions';
import { manageCallUrl } from '@/lib/bookingServer';
import { waRecipient } from '@/lib/phone';
import { CONTACT } from '@/lib/bim';

const PHONE_RE = /^[+()\d\s.-]{6,25}$/;

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'];

/** De dónde viene la solicitud (ver src/lib/attribution.ts): dominio de llegada, página de entrada y página del formulario. */
const PATH_RE = /^\/[\w\-/.]{0,119}$/;
function sanitizeOrigin(input: any): { referrer: string; landing: string; page: string } | null {
  if (!input || typeof input !== 'object') return null;
  const referrer = typeof input.referrer === 'string' && /^[a-z0-9.-]{0,100}$/i.test(input.referrer) ? input.referrer.toLowerCase() : '';
  const landing = typeof input.landing === 'string' && PATH_RE.test(input.landing) ? input.landing : '';
  const page = typeof input.page === 'string' && PATH_RE.test(input.page) ? input.page : '';
  return referrer || landing || page ? { referrer, landing, page } : null;
}

/** Ad attribution captured by the landing: keep only known keys, short strings. */
function sanitizeUtm(input: any): Record<string, string> | null {
  if (!input || typeof input !== 'object') return null;
  const out: Record<string, string> = {};
  for (const key of UTM_KEYS) {
    const value = input[key];
    if (typeof value === 'string' && value.trim()) out[key] = sanitizeString(value, 200);
  }
  return Object.keys(out).length ? out : null;
}

// POST /api/public/contact - request from the public site (no auth).
//   kind "call"     → quiere una llamada: teléfono y respuestas previas. El día y la hora los elige después en el
//                      calendario propio (POST /api/public/booking con el id y la firma que devolvemos aquí)
//   kind "proposal" → free-text proposal request (default when no kind is sent)
//   source "landing" → the ads landing form: WhatsApp + name (+ business/interest); email is optional
//                      and ad attribution (utm_*, fbclid) is stored with the lead
// Always persisted as a lead first, so nothing is lost even if Resend isn't configured.
// Email notification to the agency is best-effort on top of that.
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rateLimitResult = checkRateLimit(`contact:${ip}`, 5, 60 * 1000);
    if (!rateLimitResult.allowed) {
      await reportSuspicious({ ip, kind: 'rate_limited', path: req.nextUrl?.pathname, userAgent: req.headers.get('user-agent') });
      return NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const kind: 'call' | 'proposal' = body.kind === 'call' ? 'call' : 'proposal';
    const source: 'website' | 'landing' = body.source === 'landing' ? 'landing' : 'website';

    // Honeypot: real people never see or fill this field. Pretend success so bots don't retry.
    if (typeof body.website === 'string' && body.website.trim() !== '') {
      await reportSuspicious({ ip, kind: 'bot_honeypot', path: req.nextUrl?.pathname, userAgent: req.headers.get('user-agent') });
      return NextResponse.json({ success: true });
    }

    const name = sanitizeString(body.name || '', 200);
    const email = (body.email || '').trim();
    const company = sanitizeString(body.company || '', 200);
    const phone = sanitizeString(body.phone || '', 25);
    let message = sanitizeString(body.message || '', 4000);

    if (!name) {
      return NextResponse.json({ error: 'Dinos tu nombre' }, { status: 400 });
    }
    // Landing leads come from WhatsApp-first ad traffic: the email is optional there (but must be valid if given)
    const emailOptional = source === 'landing' && kind === 'proposal';
    if (email ? !isValidEmail(email) : !emailOptional) {
      return NextResponse.json({ error: 'Introduce un email válido' }, { status: 400 });
    }

    // Sin prefijo de país no se le puede escribir por WhatsApp ni llamar desde España: los formularios lo piden con una lista
    if (phone && PHONE_RE.test(phone) && !waRecipient(phone)) {
      return NextResponse.json({ error: 'Falta el prefijo de tu país en el teléfono (por ejemplo +57 o +52).' }, { status: 400 });
    }

    let pack: { id: string; website: string; product: string; runs_ads: string } | null = null;
    let answers: ReturnType<typeof sanitizeAnswers> | null = null;

    if (kind === 'call') {
      if (!phone || !PHONE_RE.test(phone)) {
        return NextResponse.json({ error: 'Introduce un teléfono válido' }, { status: 400 });
      }
      answers = sanitizeAnswers(body.answers);
      // The extra comment is optional for calls; the column is NOT NULL, so keep a readable placeholder.
      if (!message) message = 'Sin comentarios adicionales.';
    } else if (source === 'landing') {
      // Landing form: the phone is the way to reach them; "¿Qué te interesa?" is optional
      if (!phone || !PHONE_RE.test(phone)) {
        return NextResponse.json({ error: 'Introduce un WhatsApp válido' }, { status: 400 });
      }
      if (body.pack === 'welcome') {
        // Pack de Bienvenida: short qualification form (empresa = name, web/tienda, producto, ¿anuncios?)
        if (welcomeSpots().soldOut) {
          return NextResponse.json({ error: 'Las plazas del Pack de Bienvenida se han agotado.' }, { status: 409 });
        }
        const website = sanitizeString(body.packData?.website || '', 300);
        const product = sanitizeString(body.packData?.product || '', 300);
        const runsAds = body.packData?.runsAds === 'Sí' ? 'Sí' : body.packData?.runsAds === 'No' ? 'No' : '';
        if (!website || !product || !runsAds) {
          return NextResponse.json({ error: 'Completa todos los campos del formulario' }, { status: 400 });
        }
        pack = { id: 'welcome', website, product, runs_ads: runsAds };
        message = [
          `${WELCOME_PACK.name} (${WELCOME_PACK.price} € ${VAT_LABEL})`,
          `Web o tienda: ${website}`,
          `Producto a promocionar: ${product}`,
          `¿Ya hace anuncios en redes?: ${runsAds}`,
        ].join('\n');
      }
      if (!message) message = 'Sin comentarios adicionales.';
    } else if (!message) {
      return NextResponse.json({ error: 'Cuéntanos qué necesitas' }, { status: 400 });
    }

    // Formularios de las páginas de programas: qué programa interesa y desde qué página llega el lead.
    // El programa va como `needs` (el panel y el email ya lo muestran como «Necesita») y el origen, en el mensaje.
    // La landing de anuncios también lo manda (Máster BIM presencial u online), junto a la atribución del anuncio.
    let landingNeeds: string[] | null = null;
    let quiz: Quiz = {};
    // El online aún no está abierto: se guarda en la lista de espera, sin llamada ni seguimientos
    let waitlist = false;
    if (kind === 'proposal') {
      const interest = sanitizeString(body.interest || '', 120);
      waitlist = !ONLINE_OPEN && !!interest && programFromInterest(interest) === 'online';
      const page = typeof body.page === 'string' && /^\/[\w\-/]{0,119}$/.test(body.page) ? body.page : '';
      if (source === 'website') {
        if (interest) answers = { needs: [interest], budget: '', timeline: '' };
        if (page) message = `${message}\n\nOrigen: ${page}`;
      } else if (interest && !body.pack) {
        landingNeeds = [interest];
        // Preguntas del formulario por pasos: van en el mensaje (CRM, email y Telegram) y guardadas aparte
        const program = programFromInterest(interest);
        quiz = sanitizeQuiz(body.quiz);
        const summary = quizSummary(program, quiz);
        if (summary) message = `${message}\n${summary}`;
        if (page) message = `${message}\n\nOrigen: ${page}`;
      }
    }

    // Self-hosted deployments serve a single agency — the earliest-created
    // profile is the owner (matches /api/public/branding and /api/public/checkout).
    const { data: owner } = await supabaseAdmin
      .from('profiles')
      .select('id, business_name')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!owner) {
      console.error('Contact form: no agency profile found to attach the lead to');
      return NextResponse.json({ error: 'Las reservas no están disponibles todavía' }, { status: 503 });
    }

    // Datos del anuncio y origen de la visita: los manda cualquier formulario de la web
    const utm = sanitizeUtm(body.utm) || sanitizeUtm(body.origin?.utm);
    const origin = sanitizeOrigin(body.origin);

    const answersValue =
          answers ??
          (source === 'landing' && (utm || pack || landingNeeds)
            ? {
                ...(landingNeeds ? { needs: landingNeeds, budget: '', timeline: quiz.timeline || '' } : {}),
                ...(Object.keys(quiz).length ? { quiz } : {}),
                ...(pack ? { pack } : {}),
                ...(utm ? { utm } : {}),
              }
            : null);
    const fullAnswers =
      utm || origin || waitlist
        ? { ...((answersValue as any) || {}), ...(utm && !(answersValue as any)?.utm ? { utm } : {}), ...(origin ? { origin } : {}), ...(waitlist ? { waitlist: 'online' } : {}) }
        : answersValue;

    // ¿Ya la tenemos? Misma persona (email o teléfono) con un lead abierto en los últimos 60 días:
    // no se crea otro, se apunta en el que ya hay y vuelve a la cola de hoy. Así no hay duplicados que gestionar.
    let duplicateOf: { id: string; notes: string | null; answers: any } | null = null;
    {
      const since = new Date(Date.now() - 60 * 86400000).toISOString();
      const { data: recent } = await supabaseAdmin
        .from('leads')
        .select('id, email, phone, notes, answers, status')
        .eq('owner_id', owner.id)
        .neq('status', 'lost')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(500);
      const pk = phoneKey(phone);
      const em = email.toLowerCase();
      duplicateOf =
        (recent || []).find((r: any) => (em && r.email && r.email.toLowerCase() === em) || (pk && phoneKey(r.phone) === pk)) || null;
    }

    let lead: { id: string } | null = null;
    let insertError: unknown = null;
    if (duplicateOf) {
      const stampNow = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const what = waitlist ? 'Se ha apuntado a la lista de espera del online' : kind === 'call' ? 'Ha vuelto a pedir una llamada' : 'Se ha vuelto a inscribir';
      const line = `[${stampNow}] ${what} (${source === 'landing' ? 'landing' : 'web'}): ${message.replace(/\s+/g, ' ').slice(0, 300)}`;
      const prevAnswers = duplicateOf.answers || {};
      // Quien ya está hablando del presencial sigue igual: solo queda apuntado en sus notas
      const listed = waitlist && (!prevAnswers.needs?.length || programFromInterest(prevAnswers.needs[0]) === 'online');
      // Estaba esperando al online y ahora pide otro programa: sale de la lista y vuelve a ser un lead por atender
      const leaves = !waitlist && !!landingNeeds && prevAnswers.waitlist === 'online';
      const { waitlist: _was, ...kept } = prevAnswers;
      const { error } = await supabaseAdmin
        .from('leads')
        .update({
          ...(leaves ? { status: 'new' } : {}),
          notes: duplicateOf.notes ? `${duplicateOf.notes}\n${line}` : line,
          ...(waitlist ? {} : { next_action_at: new Date().toISOString() }),
          updated_at: new Date().toISOString(),
          // Se conserva la atribución de la primera vez; si no tenía, se guarda la de ahora
          // Las respuestas del formulario sí se actualizan: valen las últimas
          ...((utm && !prevAnswers.utm) || (origin && !prevAnswers.origin) || Object.keys(quiz).length || listed || leaves
            ? { answers: { ...(leaves ? { ...kept, needs: landingNeeds } : prevAnswers), ...(listed ? { waitlist: 'online' } : {}), ...(Object.keys(quiz).length ? { needs: landingNeeds, quiz, ...(quiz.timeline ? { timeline: quiz.timeline } : {}) } : {}), ...(utm && !prevAnswers.utm ? { utm } : {}), ...(origin && !prevAnswers.origin ? { origin } : {}) } }
            : {}),
        })
        .eq('id', duplicateOf.id);
      insertError = error;
      lead = { id: duplicateOf.id };
    } else {
      const res = await supabaseAdmin
        .from('leads')
        .insert({
          owner_id: owner.id,
          name,
          email,
          company: company || null,
          phone: phone || null,
          message,
          source,
          kind,
          answers: fullAnswers,
          ...(waitlist ? { status: 'followup', next_action_at: null } : { next_action_at: new Date().toISOString() }),
        })
        .select('id')
        .single();
      lead = res.data;
      insertError = res.error;
    }

    if (insertError) {
      console.error('Contact form: failed to save lead:', insertError);
      return NextResponse.json({ error: 'No se pudo enviar. Inténtalo de nuevo.' }, { status: 500 });
    }

    // CRM: quien deja su email entra en Contactos. Solo queda suscrito a campañas si marcó la casilla de
    // novedades (body.marketing === true); si no, se le puede atender pero no entra en envíos masivos.
    if (email) {
      try {
        await upsertContacts(supabaseAdmin, owner.id, [{ email, name, phone, company }], {
          source: 'web',
          consent: body.marketing === true,
          extraTags: ['Lead'],
        });
      } catch (contactError) {
        console.error('Contact form: lead saved but the contact could not be created:', contactError);
      }
    }

    // Meta API de conversiones: el mismo Lead que el píxel (mismo event_id), por si el navegador lo bloqueó.
    // Solo con consentimiento de publicidad, que el navegador nos indica.
    const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    const pagePath = typeof body.page === 'string' && /^\/[\w\-/]{0,119}$/.test(body.page) ? body.page : source === 'landing' ? '/landing' : '/';
    if (lead?.id && !waitlist && body.consent?.marketing === true) {
      await sendCapiEvent({
        eventName: 'Lead',
        eventId: `lead-${lead.id}`,
        sourceUrl: `${siteOrigin}${pagePath}`,
        email: email || null,
        phone: phone || null,
        name,
        ip,
        userAgent: req.headers.get('user-agent'),
        fbp: typeof body.fbp === 'string' ? body.fbp : null,
        fbc: typeof body.fbc === 'string' ? body.fbc : null,
        customData: { content_name: landingNeeds?.[0] || (kind === 'call' ? 'Llamada' : 'Propuesta') },
      });
    }

    // Reserva directa (/agendar-llamada): el aviso a admisiones lo manda la reserva, con el día y la hora.
    // Aquí no se avisa para no mandar dos mensajes por la misma persona en el mismo segundo.
    const bookingFollows = kind === 'call' && body.booking === true;

    // Best-effort Telegram alert (needs TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID) — never blocks the lead.
    const siteBase = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    if (!bookingFollows) await sendTelegram(
      leadAlertText({ id: lead?.id, name, email: email || null, phone: phone || null, company: company || null, message, kind, source, packName: pack ? 'Bienvenida' : null, utmSource: utm?.utm_source || null }),
      { label: 'Abrir en el panel', url: `${siteBase}/portal/leads${lead?.id ? `?open=${lead.id}` : ''}` }
    );

    // Best-effort email notification — the lead is already saved regardless of this.
    const mailer = await resolveLeadMailer(supabaseAdmin, owner.id).catch(() => null);

    if (mailer && !bookingFollows) {
      try {
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
        const mail = leadEmail(
          { name, email: email || null, phone: phone || null, company: company || null, message, kind, source, answers, pack, utm },
          {
            brand: owner.business_name || undefined,
            panelUrl: `${siteUrl}/portal/leads${lead?.id ? `?open=${lead.id}` : ''}`,
          }
        );
        await sendLeadMail(mailer, { ...mail, replyTo: email || undefined, idempotencyKey: lead?.id ? `lead-${lead.id}` : undefined });
      } catch (emailError) {
        console.error('Contact form: lead saved but email notification failed:', emailError);
      }
      // Respuesta inmediata a quien se inscribe desde la landing: confirma y le da el siguiente paso (reservar llamada).
      if (email && source === 'landing' && kind === 'proposal' && !pack && lead?.id) {
        try {
          const interest = landingNeeds?.[0] || 'Máster BIM';
          const waText = `Hola, soy ${name}. Acabo de inscribirme al ${interest} en la web de IDESIE. ¿Me contáis los siguientes pasos?`;
          const ack = waitlist ? waitlistEmail({ name, interest, siteUrl: siteOrigin, brand: owner.business_name || undefined }) : leadAckEmail({
            name,
            interest,
            bookingUrl: manageCallUrl(siteOrigin, lead.id, leadToken(lead.id)),
            whatsappUrl: `${CONTACT.whatsappHref}?text=${encodeURIComponent(waText)}`,
            ...(programFromInterest(interest) === 'online' ? { shopUrl: `${siteOrigin}/tienda/master-bim-online` } : {}),
            brand: owner.business_name || undefined,
          });
          const admissionsReplyTo = process.env.LEAD_REPLY_TO?.trim() || CONTACT.email;
          await sendLeadMail(mailerFor(mailer, email), { ...ack, replyTo: admissionsReplyTo, idempotencyKey: `ack-${lead.id}` });
        } catch (ackError) {
          console.error('Contact form: lead saved but the confirmation to the lead failed:', ackError);
        }
      }
    } else if (!mailer) {
      console.warn('Contact form: no email configured (RESEND_API_KEY) — lead saved, no email sent.');
    }

    // WhatsApp: no se le escribe al momento, porque está eligiendo la hora. Si no reserva, le escribe la tarea de cada hora (engine.ts).
    return NextResponse.json({ success: true, id: lead?.id, token: lead?.id ? leadToken(lead.id) : undefined });
  } catch (error: any) {
    console.error('Contact form error:', error);
    return NextResponse.json({ error: 'No se pudo enviar. Inténtalo de nuevo.' }, { status: 500 });
  }
}
